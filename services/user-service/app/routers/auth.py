"""
Auth router — all endpoints under /api/v1/auth
"""
import secrets
import uuid

from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.repositories.refresh_token_repository import RefreshTokenRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    ForgotPasswordRequest,
    GoogleAuthURL,
    LoginRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserMeResponse,
    ChangePasswordRequest,
    CreateTechnicianRequest,
)
from app.services.auth_service import AuthService, decode_access_token

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


# ── Dependency: get AuthService ────────────────────────────────────────────

def get_auth_service(db: AsyncSession = Depends(get_db)) -> AuthService:
    return AuthService(
        user_repo=UserRepository(db),
        token_repo=RefreshTokenRepository(db),
    )


# ── Dependency: get current user from Bearer token ─────────────────────────

async def get_current_user_id(
    request: Request,
) -> uuid.UUID:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token d'authentification manquant.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = auth_header.split(" ", 1)[1]
    payload = decode_access_token(token)
    return uuid.UUID(payload["sub"])


# ── Endpoints ──────────────────────────────────────────────────────────────


@router.post(
    "/register",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Inscription avec email + mot de passe",
)
async def register(
    data: RegisterRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
):
    result = await service.register(data, request)
    return MessageResponse(message=result["message"])


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Connexion avec email + mot de passe",
)
async def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    service: AuthService = Depends(get_auth_service),
):
    tokens = await service.login(data, request)

    # Also set refresh token as HttpOnly cookie (additional security layer)
    response.set_cookie(
        key="refresh_token",
        value=tokens.refresh_token,
        httponly=True,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
        max_age=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )
    return tokens


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Renouveler le token d'accès",
)
async def refresh_token(
    data: RefreshRequest,
    request: Request,
    response: Response,
    service: AuthService = Depends(get_auth_service),
):
    tokens = await service.refresh(data.refresh_token, request)
    response.set_cookie(
        key="refresh_token",
        value=tokens.refresh_token,
        httponly=True,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
        max_age=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )
    return tokens


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Déconnexion (révocation du refresh token)",
)
async def logout(
    data: RefreshRequest,
    response: Response,
    service: AuthService = Depends(get_auth_service),
):
    result = await service.logout(data.refresh_token)
    response.delete_cookie("refresh_token", path="/api/v1/auth")
    return MessageResponse(message=result["message"])


@router.post(
    "/logout-all",
    response_model=MessageResponse,
    summary="Déconnecter toutes les sessions",
)
async def logout_all(
    response: Response,
    user_id: uuid.UUID = Depends(get_current_user_id),
    service: AuthService = Depends(get_auth_service),
):
    result = await service.logout_all(user_id)
    response.delete_cookie("refresh_token", path="/api/v1/auth")
    return MessageResponse(message=result["message"])


@router.get(
    "/me",
    response_model=UserMeResponse,
    summary="Informations de l'utilisateur connecté",
)
async def me(
    user_id: uuid.UUID = Depends(get_current_user_id),
    service: AuthService = Depends(get_auth_service),
):
    return await service.get_me(user_id)


@router.get(
    "/verify-email",
    response_model=MessageResponse,
    summary="Vérifier l'email via le token du lien",
)
async def verify_email(
    token: str = Query(..., description="Token de vérification reçu par email"),
    service: AuthService = Depends(get_auth_service),
):
    result = await service.verify_email(token)
    return MessageResponse(message=result["message"])


@router.post(
    "/verify-email",
    response_model=MessageResponse,
    summary="Confirmer la vérification email (appelé par le bouton frontend)",
)
async def confirm_verify_email(
    token: str = Query(...),
    service: AuthService = Depends(get_auth_service),
):
    result = await service.verify_email(token)
    return MessageResponse(message=result["message"])


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    summary="Renvoyer l'email de vérification",
)
async def resend_verification(
    data: ForgotPasswordRequest,  # reusing — just needs email
    service: AuthService = Depends(get_auth_service),
):
    result = await service.resend_verification(data.email)
    return MessageResponse(message=result["message"])


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Demander la réinitialisation du mot de passe",
)
async def forgot_password(
    data: ForgotPasswordRequest,
    service: AuthService = Depends(get_auth_service),
):
    result = await service.forgot_password(data.email)
    return MessageResponse(message=result["message"])


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Réinitialiser le mot de passe avec le token",
)
async def reset_password(
    data: ResetPasswordRequest,
    service: AuthService = Depends(get_auth_service),
):
    result = await service.reset_password(data.token, data.new_password)
    return MessageResponse(message=result["message"])


@router.post(
    "/change-password",
    response_model=MessageResponse,
    summary="Changer son mot de passe",
)
async def change_password(
    data: ChangePasswordRequest,
    user_id: uuid.UUID = Depends(get_current_user_id),
    service: AuthService = Depends(get_auth_service),
):
    result = await service.change_password(user_id, data.current_password, data.new_password)
    return MessageResponse(message=result["message"])


@router.post(
    "/admin/create-technician",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Créer un compte technicien (admin uniquement)",
)
async def create_technician(
    data: CreateTechnicianRequest,
    request: Request,
    admin_id: uuid.UUID = Depends(get_current_user_id),
    service: AuthService = Depends(get_auth_service),
):
    result = await service.create_technician(data, request, admin_id)
    return MessageResponse(message=result["message"])


# ── Google OAuth 2.0 ──────────────────────────────────────────────────────


@router.get(
    "/google",
    response_model=GoogleAuthURL,
    summary="Obtenir l'URL d'autorisation Google",
)
async def google_auth():
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Google OAuth non configuré sur ce serveur.",
        )
    state = secrets.token_urlsafe(16)
    from app.services.auth_service import get_google_auth_url
    url = get_google_auth_url(state)
    return GoogleAuthURL(url=url)


@router.get(
    "/google/callback",
    summary="Callback Google OAuth — échange le code et redirige vers le frontend",
)
async def google_callback(
    code: str = Query(...),
    state: str = Query(...),
    request: Request = None,
    service: AuthService = Depends(get_auth_service),
):
    from fastapi.responses import RedirectResponse

    tokens = await service.google_callback(code, state, request)

    # Redirect to frontend with tokens in query params
    # The frontend reads them, stores in localStorage, then cleans the URL
    frontend_url = (
        f"{settings.FRONTEND_URL}/citizen/auth/google/success"
        f"?access_token={tokens.access_token}"
        f"&refresh_token={tokens.refresh_token}"
        f"&expires_in={tokens.expires_in}"
    )
    redirect = RedirectResponse(url=frontend_url)
    redirect.set_cookie(
        key="refresh_token",
        value=tokens.refresh_token,
        httponly=True,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
        max_age=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )
    return redirect
