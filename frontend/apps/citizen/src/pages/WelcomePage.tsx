import { Link } from "react-router-dom";
import { useAuth } from "@smartcity/auth-ui";

// ── Feature card ──────────────────────────────────────────────────────────

function FeatureCard({
  icon, title, description,
}: {
  icon: string; title: string; description: string;
}) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
      <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-2xl mb-4">
        {icon}
      </div>
      <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
    </div>
  );
}

// ── Stat card ─────────────────────────────────────────────────────────────

function StatCard({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <p className="text-3xl sm:text-4xl font-bold text-white">{value}</p>
      <p className="text-blue-200 text-sm mt-1">{label}</p>
    </div>
  );
}

// ── Step ──────────────────────────────────────────────────────────────────

function Step({
  number, title, description,
}: {
  number: number; title: string; description: string;
}) {
  return (
    <div className="flex gap-4">
      <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0 mt-0.5">
        {number}
      </div>
      <div>
        <h4 className="font-semibold text-gray-900">{title}</h4>
        <p className="text-sm text-gray-500 mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function WelcomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-white">

      {/* ── Navbar ──────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🏙️</span>
            <span className="font-bold text-gray-900 text-lg">Smart City</span>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to="/"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm
                  font-semibold rounded-xl transition-colors"
              >
                Mon espace →
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-gray-600 hover:text-gray-900 text-sm font-medium
                    transition-colors"
                >
                  Connexion
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm
                    font-semibold rounded-xl transition-colors"
                >
                  S'inscrire gratuitement
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-96 h-96 bg-white/5 rounded-full" />
          <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-white/5 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-white/3 rounded-full" />
        </div>

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-32 text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur rounded-full
            px-4 py-2 text-blue-100 text-sm font-medium mb-8">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
            Plateforme citoyenne active
          </div>

          <h1 className="text-4xl sm:text-6xl font-bold text-white leading-tight mb-6">
            Votre ville,<br />
            <span className="text-blue-200">votre voix</span>
          </h1>

          <p className="text-lg sm:text-xl text-blue-100 max-w-2xl mx-auto leading-relaxed mb-10">
            Signalez les problèmes de votre quartier en quelques secondes.
            Suivez leur résolution en temps réel. Ensemble, améliorons notre ville.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/register"
              className="w-full sm:w-auto px-8 py-4 bg-white text-blue-700 font-bold
                rounded-2xl hover:bg-blue-50 transition-all shadow-lg hover:shadow-xl
                hover:-translate-y-0.5 text-center"
            >
              Commencer gratuitement →
            </Link>
            <Link
              to="/login"
              className="w-full sm:w-auto px-8 py-4 bg-white/15 backdrop-blur text-white
                font-semibold rounded-2xl hover:bg-white/25 transition-all border
                border-white/20 text-center"
            >
              J'ai déjà un compte
            </Link>
          </div>

          {/* Preview mockup */}
          <div className="mt-16 relative">
            <div className="bg-white/10 backdrop-blur rounded-2xl p-4 max-w-lg mx-auto border border-white/20">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-3 h-3 rounded-full bg-red-400" />
                <div className="w-3 h-3 rounded-full bg-yellow-400" />
                <div className="w-3 h-3 rounded-full bg-green-400" />
                <div className="flex-1 bg-white/20 rounded-full h-5 ml-2" />
              </div>
              <div className="space-y-3">
                {[
                  { icon: "🚧", title: "Nid de poule rue de la Paix", status: "En cours", color: "bg-yellow-400" },
                  { icon: "💡", title: "Lampadaire cassé avenue Foch", status: "Résolu", color: "bg-green-400" },
                  { icon: "🗑️", title: "Débordement poubelle parc central", status: "Signalé", color: "bg-blue-400" },
                ].map(({ icon, title, status, color }) => (
                  <div key={title} className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3">
                    <span className="text-lg">{icon}</span>
                    <span className="flex-1 text-white text-sm font-medium truncate">{title}</span>
                    <span className={`flex items-center gap-1.5 text-xs text-white font-medium`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${color}`} />
                      {status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats ───────────────────────────────────────────────────── */}
      <section className="bg-blue-600 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
            <StatCard value="12 500+" label="Incidents résolus" />
            <StatCard value="8 200+"  label="Citoyens actifs" />
            <StatCard value="94%"     label="Taux de résolution" />
            <StatCard value="< 48h"   label="Délai moyen" />
          </div>
        </div>
      </section>

      {/* ── Features ────────────────────────────────────────────────── */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Tout ce dont vous avez besoin
            </h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              Une plateforme complète pour signaler, suivre et résoudre
              les problèmes de votre ville.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <FeatureCard
              icon="📍"
              title="Géolocalisation précise"
              description="Localisez l'incident sur la carte interactivement ou laissez le GPS le faire automatiquement."
            />
            <FeatureCard
              icon="📸"
              title="Photo en un clic"
              description="Ajoutez une photo directement depuis votre téléphone pour documenter le problème."
            />
            <FeatureCard
              icon="🔔"
              title="Notifications temps réel"
              description="Recevez une notification à chaque changement de statut de vos incidents."
            />
            <FeatureCard
              icon="🔧"
              title="Techniciens qualifiés"
              description="Vos signalements sont assignés aux techniciens compétents les plus proches."
            />
            <FeatureCard
              icon="📊"
              title="Suivi transparent"
              description="Suivez l'avancement de chaque incident de la déclaration à la résolution."
            />
            <FeatureCard
              icon="🤝"
              title="Impact collectif"
              description="Vos signalements contribuent à améliorer la qualité de vie de toute la ville."
            />
          </div>
        </div>
      </section>

      {/* ── How it works ────────────────────────────────────────────── */}
      <section className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-4">
                Simple comme bonjour
              </h2>
              <p className="text-gray-500 mb-10">
                En moins de 2 minutes, votre signalement est enregistré
                et transmis au bon service.
              </p>
              <div className="space-y-6">
                <Step
                  number={1}
                  title="Créez votre compte"
                  description="Inscription gratuite en 30 secondes avec votre email ou Google."
                />
                <Step
                  number={2}
                  title="Signalez le problème"
                  description="Décrivez l'incident, ajoutez une photo et localisez-le sur la carte."
                />
                <Step
                  number={3}
                  title="Suivez la résolution"
                  description="Recevez des notifications à chaque avancement jusqu'à la résolution."
                />
              </div>
            </div>

            {/* Visual */}
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl p-8">
              <div className="space-y-4">
                {[
                  { icon: "🚧", title: "Voirie dégradée", category: "Voirie", time: "Il y a 2h", progress: 75, status: "En cours", statusColor: "text-yellow-600 bg-yellow-50" },
                  { icon: "💡", title: "Éclairage défaillant", category: "Éclairage", time: "Il y a 1j", progress: 100, status: "Résolu ✓", statusColor: "text-green-600 bg-green-50" },
                  { icon: "🌳", title: "Arbre dangereux", category: "Espaces verts", time: "Il y a 3h", progress: 25, status: "Signalé", statusColor: "text-blue-600 bg-blue-50" },
                ].map(({ icon, title, category, time, progress, status, statusColor }) => (
                  <div key={title} className="bg-white rounded-2xl p-4 shadow-sm">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{icon}</span>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{title}</p>
                          <p className="text-xs text-gray-400">{category} · {time}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusColor}`}>
                        {status}
                      </span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          progress === 100 ? "bg-green-500" :
                          progress > 50 ? "bg-yellow-500" : "bg-blue-500"
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────── */}
      <section className="py-20 bg-gradient-to-br from-blue-700 to-indigo-700">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Prêt à agir pour votre ville ?
          </h2>
          <p className="text-blue-200 text-lg mb-10">
            Rejoignez des milliers de citoyens qui améliorent leur quartier
            chaque jour.
          </p>
          <Link
            to="/register"
            className="inline-block px-10 py-4 bg-white text-blue-700 font-bold
              rounded-2xl hover:bg-blue-50 transition-all shadow-xl
              hover:shadow-2xl hover:-translate-y-1 text-lg"
          >
            Rejoindre Smart City — C'est gratuit →
          </Link>
          <p className="mt-6 text-blue-300 text-sm">
            Déjà inscrit ?{" "}
            <Link to="/login" className="text-white underline hover:no-underline">
              Connectez-vous ici
            </Link>
          </p>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <footer className="bg-gray-900 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row
          items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏙️</span>
            <span className="text-white font-semibold">Smart City</span>
          </div>
          <p className="text-gray-500 text-sm">
            © 2026 Smart City Platform. Tous droits réservés.
          </p>
          <div className="flex gap-6 text-sm text-gray-500">
            <a href="#" className="hover:text-white transition-colors">Confidentialité</a>
            <a href="#" className="hover:text-white transition-colors">CGU</a>
            <a href="#" className="hover:text-white transition-colors">Contact</a>
          </div>
        </div>
      </footer>

    </div>
  );
}
