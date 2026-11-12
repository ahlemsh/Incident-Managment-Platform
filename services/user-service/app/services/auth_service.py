"""
AuthService — core authentication logic:
  - bcrypt password hashing/verification
  - JWT access token creation & validation
  - Refresh token rotation
  - Email verification flow
  - Google OAuth 2.0 (authorization URL + callback)
"""
import hashlib
import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone

logger = logging.getLogger(__name__)
from typing import Any

from authlib.integrations.httpx_client import AsyncOAuth2Client
from fastapi import HTTPException, Request, status
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.repositories.refresh_token_repository import RefreshTokenRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserMeResponse
from app.services.email_service import send_verification_email

# ── Password hashing ───────────────────────────────────────────────────────

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return _pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_context.verify(plain, hashed)


# ── JWT helpers ────────────────────────────────────────────────────────────

def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def create_access_token(user: User) -> str:
    expire = _now_utc() + timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "email_verified": user.email_verified,
        "auth_provider": user.auth_provider,
        "exp": expire,
        "iat": _now_utc(),
        "type": "access",
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_raw_refresh_token() -> str:
    """Generate a cryptographically secure random refresh token."""
    return secrets.token_urlsafe(64)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token. Raises HTTPException on failure."""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        if payload.get("type") != "access":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return payload
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalide ou expiré",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


# ── Google OAuth helpers ────────────────────────────────────────────────────

_GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
_GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
_GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"


def get_google_auth_url(state: str) -> str:
    client = AsyncOAuth2Client(
        client_id=settings.GOOGLE_CLIENT_ID,
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
    )
    url, _ = client.create_authorization_url(
        _GOOGLE_AUTHORIZE_URL,
        scope="openid email profile",
        state=state,
        access_type="offline",
        prompt="select_account",
    )
    return url


# ── AuthService ────────────────────────────────────────────────────────────


class AuthService:
    def __init__(
        self,
        user_repo: UserRepository,
        token_repo: RefreshTokenRepository,
    ) -> None:
        self.user_repo = user_repo
        self.token_repo = token_repo

    # ── Register ──────────────────────────────────────────────────────────

    async def register(self, data: RegisterRequest, request: Request) -> dict:
        # 1. Check duplicate email
        existing = await self.user_repo.get_by_email(data.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette adresse email est déjà utilisée.",
            )

        # 2. Create user (not verified yet)
        verification_token = secrets.token_urlsafe(32)
        expires = _now_utc() + timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS)

        user = User(
            email=data.email,
            password_hash=hash_password(data.password),
            first_name=data.first_name,
            last_name=data.last_name,
            phone=data.phone,
            role="citizen",
            is_active=True,
            email_verified=False,
            auth_provider="email",
            email_verification_token=verification_token,
            email_verification_expires=expires,
        )
        user = await self.user_repo.create(user)

        # 3. Send verification email (fire-and-forget style — never blocks)
        await send_verification_email(user.email, user.first_name, verification_token)

        return {"email": user.email, "message": "Compte créé. Vérifiez votre email."}

    # ── Login ─────────────────────────────────────────────────────────────

    async def login(
        self, data: LoginRequest, request: Request
    ) -> TokenResponse:
        # 1. Find user
        user = await self.user_repo.get_by_email(data.email)
        if not user or not user.password_hash:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email ou mot de passe incorrect.",
            )

        # 2. Verify password
        if not verify_password(data.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email ou mot de passe incorrect.",
            )

        # 3. Check account active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Compte désactivé. Contactez l'administrateur.",
            )

        # 4. Require email verification
        if not user.email_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Veuillez vérifier votre adresse email avant de vous connecter.",
                headers={"X-Verify-Email": "required"},
            )

        return await self._issue_tokens(user, request)

    # ── Verify email ──────────────────────────────────────────────────────

    async def verify_email(self, token: str) -> dict:
        # Use a fresh query to avoid stale session state
        user = await self.user_repo.get_by_verification_token(token)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Lien de vérification invalide.",
            )

        if user.email_verification_expires and user.email_verification_expires < _now_utc():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Lien de vérification expiré. Demandez-en un nouveau.",
            )

        user.email_verified = True
        user.email_verification_token = None
        user.email_verification_expires = None
        await self.user_repo.update(user)
        await self.user_repo.session.commit()

        return {"message": "Email vérifié avec succès. Vous pouvez vous connecter."}

    # ── Resend verification ───────────────────────────────────────────────

    async def resend_verification(self, email: str) -> dict:
        user = await self.user_repo.get_by_email(email)
        if not user:
            # Security: don't reveal whether the email exists
            return {"message": "Si ce compte existe, un email a été envoyé."}

        if user.email_verified:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cet email est déjà vérifié.",
            )

        token = secrets.token_urlsafe(32)
        expires = _now_utc() + timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS)
        user.email_verification_token = token
        user.email_verification_expires = expires
        await self.user_repo.update(user)

        await send_verification_email(user.email, user.first_name, token)
        return {"message": "Email de vérification renvoyé."}

    # ── Refresh tokens ────────────────────────────────────────────────────

    async def refresh(self, raw_refresh_token: str, request: Request) -> TokenResponse:
        stored = await self.token_repo.get_by_raw_token(raw_refresh_token)
        if not stored:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token invalide ou expiré.",
            )

        user = await self.user_repo.get_by_id(stored.user_id)
        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Utilisateur introuvable.",
            )

        # Rotate: revoke old, issue new
        await self.token_repo.revoke(raw_refresh_token)
        return await self._issue_tokens(user, request)

    # ── Logout ────────────────────────────────────────────────────────────

    async def logout(self, raw_refresh_token: str) -> dict:
        await self.token_repo.revoke(raw_refresh_token)
        return {"message": "Déconnexion réussie."}

    async def logout_all(self, user_id: uuid.UUID) -> dict:
        await self.token_repo.revoke_all_for_user(user_id)
        return {"message": "Toutes les sessions ont été déconnectées."}

    # ── Forgot / reset password ───────────────────────────────────────────

    async def forgot_password(self, email: str) -> dict:
        from app.services.email_service import send_password_reset_email

        user = await self.user_repo.get_by_email(email)
        if not user or user.auth_provider != "email":
            return {"message": "Si ce compte existe, un email a été envoyé."}

        token = secrets.token_urlsafe(32)
        expires = _now_utc() + timedelta(hours=settings.PASSWORD_RESET_EXPIRE_HOURS)
        user.password_reset_token = token
        user.password_reset_expires = expires
        await self.user_repo.update(user)

        await send_password_reset_email(user.email, user.first_name, token)
        return {"message": "Si ce compte existe, un email a été envoyé."}

    async def reset_password(self, token: str, new_password: str) -> dict:
        user = await self.user_repo.get_by_reset_token(token)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Lien de réinitialisation invalide.",
            )

        if user.password_reset_expires and user.password_reset_expires < _now_utc():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Lien de réinitialisation expiré.",
            )

        user.password_hash = hash_password(new_password)
        user.password_reset_token = None
        user.password_reset_expires = None
        await self.user_repo.update(user)

        # Invalidate all refresh tokens for security
        await self.token_repo.revoke_all_for_user(user.id)
        return {"message": "Mot de passe réinitialisé avec succès."}

    # ── Google OAuth ──────────────────────────────────────────────────────

    async def google_callback(
        self, code: str, state: str, request: Request
    ) -> TokenResponse:
        import httpx

        # 1. Exchange code for tokens
        async with httpx.AsyncClient() as client:
            token_resp = await client.post(
                _GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                    "grant_type": "authorization_code",
                },
            )
            if token_resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Échec de l'authentification Google.",
                )
            google_tokens = token_resp.json()

            # 2. Fetch user info
            userinfo_resp = await client.get(
                _GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {google_tokens['access_token']}"},
            )
            if userinfo_resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Impossible de récupérer les informations Google.",
                )
            info = userinfo_resp.json()

        google_id = info.get("sub")
        email = info.get("email")
        first_name = info.get("given_name", "")
        last_name = info.get("family_name", "")
        avatar_url = info.get("picture")
        email_verified_by_google = info.get("email_verified", False)

        # 3. Find or create user
        user = await self.user_repo.get_by_google_id(google_id)
        if not user:
            user = await self.user_repo.get_by_email(email)

        if user:
            # Existing user — link Google if not already linked
            if not user.google_id:
                user.google_id = google_id
                user.auth_provider = "google"
            if avatar_url and not user.avatar_url:
                user.avatar_url = avatar_url
            if email_verified_by_google:
                user.email_verified = True
            await self.user_repo.update(user)
        else:
            # New user via Google
            user = User(
                email=email,
                password_hash=None,
                first_name=first_name,
                last_name=last_name,
                role="citizen",
                is_active=True,
                email_verified=email_verified_by_google,
                auth_provider="google",
                google_id=google_id,
                avatar_url=avatar_url,
            )
            user = await self.user_repo.create(user)

        return await self._issue_tokens(user, request)

    # ── Change password ───────────────────────────────────────────────────

    async def change_password(
        self, user_id: uuid.UUID, current_password: str, new_password: str
    ) -> dict:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail="Utilisateur introuvable.")

        # Verify current password
        if not user.password_hash or not verify_password(current_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Mot de passe actuel incorrect.")

        user.password_hash = hash_password(new_password)
        user.must_change_password = False
        await self.user_repo.update(user)
        # Invalidate all other sessions
        await self.token_repo.revoke_all_for_user(user.id)
        return {"message": "Mot de passe changé avec succès."}

    # ── Create technician (admin only) ────────────────────────────────────

    async def create_technician(
        self, data, request: Request, admin_id: uuid.UUID
    ) -> dict:
        # Verify caller is admin
        admin = await self.user_repo.get_by_id(admin_id)
        if not admin or admin.role != "admin":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                                detail="Seuls les administrateurs peuvent créer des techniciens.")

        existing = await self.user_repo.get_by_email(data.email)
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail=f"L'email {data.email} est déjà utilisé.")

        user = User(
            email=data.email,
            password_hash=hash_password(data.default_password),
            first_name=data.first_name,
            last_name=data.last_name,
            phone=data.phone,
            role="technician",
            is_active=True,
            email_verified=True,       # No email verification for admin-created accounts
            auth_provider="email",
            must_change_password=True, # Force password change on first login
        )
        user = await self.user_repo.create(user)

        # Create technician profile directly in the users schema (same DB transaction)
        await self._provision_technician_profile(
            self.user_repo.session, user.id, getattr(data, "specialization", None)
        )

        return {
            "id": str(user.id),
            "email": user.email,
            "message": f"Technicien créé. Mot de passe par défaut : {data.default_password}",
        }

    async def _provision_technician_profile(
        self,
        session: AsyncSession,
        user_id: uuid.UUID,
        specialization: str | None = None,
    ) -> None:
        """Create a technician_profiles row in the same DB session as user creation.

        technician-service is fully absorbed into Users service — no RabbitMQ event
        and no HTTP call are needed.  The profile row lives in users.technician_profiles.
        """
        from app.models.technician_profile import TechnicianProfile
        from app.repositories.technician_profile_repository import TechnicianProfileRepository

        repo = TechnicianProfileRepository(session)
        existing = await repo.get_by_user_id(user_id)
        if existing:
            logger.info("Technician profile already exists for user %s — skipping", user_id)
            return

        profile = TechnicianProfile(
            user_id=user_id,
            specialization=specialization,
            availability_status="available",
        )
        await repo.create(profile)
        logger.info("Technician profile created in users schema for user %s", user_id)

    # ── me ────────────────────────────────────────────────────────────────

    async def get_me(self, user_id: uuid.UUID) -> UserMeResponse:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable.")
        return UserMeResponse.model_validate(user)

    # ── Internal helpers ──────────────────────────────────────────────────

    async def _issue_tokens(self, user: User, request: Request) -> TokenResponse:
        # Update last_login_at
        user.last_login_at = _now_utc()
        await self.user_repo.update(user)

        # Access token (JWT)
        access_token = create_access_token(user)

        # Refresh token (opaque random string stored hashed in DB)
        raw_refresh = create_raw_refresh_token()
        expires = _now_utc() + timedelta(days=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS)

        import hashlib
        token_hash = hashlib.sha256(raw_refresh.encode()).hexdigest()

        device_info = request.headers.get("user-agent", "")[:500]
        ip = request.client.host if request.client else None

        rt = RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            device_info=device_info,
            ip_address=ip,
            expires_at=expires,
        )
        await self.token_repo.create(rt)

        return TokenResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            token_type="bearer",
            expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )
