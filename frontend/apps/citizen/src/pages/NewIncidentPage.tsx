import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { incidentsApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";
import CityMap, { DEFAULT_CENTER } from "../components/CityMap";

const CATEGORIES = [
  "Voirie",
  "Éclairage public",
  "Déchets",
  "Espaces verts",
  "Eau",
  "Bruit",
  "Sécurité",
  "Autre",
];

export default function NewIncidentPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      incidentsApi.create({
        title,
        description,
        category,
        latitude: coords![0],
        longitude: coords![1],
      }),
    onSuccess: async (created) => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["my-incidents"] });
      if (photoFile) {
        try {
          await incidentsApi.uploadPhoto(created.id, photoFile);
          queryClient.invalidateQueries({ queryKey: ["incidents", created.id] });
        } catch (err: any) {
          const status = err?.response?.status;
          const detail = err?.response?.data?.detail
            ?? (typeof err?.message === "string" ? err.message : JSON.stringify(err?.message))
            ?? "Erreur inconnue";
          toast.error(`Photo non envoyée (${status ?? "?"}) : ${detail}`);
          console.error("Upload error full:", err);
          console.error("Upload error response:", err?.response?.data);
        }
      }
      toast.success("Incident signalé avec succès !");
      navigate(`/incidents/${created.id}`);
    },
    onError: () => toast.error("Erreur lors du signalement."),
  });

  function useMyPosition() {
    if (!navigator.geolocation) {
      toast.error("Géolocalisation non disponible.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
        toast.success("Position actuelle enregistrée.");
      },
      () => {
        setLocating(false);
        toast.error("Impossible d'obtenir la position.");
      }
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!coords) {
      toast.error("Choisissez votre localisation sur la carte ou partagez votre position actuelle.");
      return;
    }
    mutation.mutate();
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-blue-600 uppercase tracking-wide">Nouveau signalement</p>
        <h1 className="text-2xl font-bold text-slate-900">Décrire l'incident</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type d'incident *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Titre *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              placeholder="Ex: Nid de poule rue de la Paix"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              placeholder="Décrivez le problème en détail..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Localisation <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={useMyPosition}
                className="flex-1 px-3 py-2.5 rounded-xl border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-50 whitespace-nowrap"
              >
                {locating ? "…" : "Ma position actuelle"}
              </button>
            </div>
            {coords && (
              <p className="mt-1 text-xs text-slate-400">
                Position sélectionnée : {coords[0].toFixed(5)}, {coords[1].toFixed(5)}
              </p>
            )}
            {!coords && (
              <p className="mt-1 text-xs text-amber-600">
                Partagez votre position actuelle ou cliquez directement sur la carte.
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Photo (optionnel)</label>
            <label className="flex flex-col items-center justify-center h-28 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 text-sm cursor-pointer hover:border-blue-300 hover:text-blue-600">
              {photoFile ? `📷 ${photoFile.name}` : "Cliquez une image ou glissez-déposez"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setPhotoFile(file);
                  if (file) {
                    setPhotoPreview(URL.createObjectURL(file));
                  } else {
                    setPhotoPreview(null);
                  }
                }}
              />
            </label>
            {photoPreview && (
              <img
                src={photoPreview}
                alt="preview"
                className="mt-2 max-h-40 rounded-xl object-cover w-full"
              />
            )}
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:bg-blue-300"
            >
              {mutation.isPending ? "Envoi…" : "Soumettre"}
            </button>
          </div>
        </div>

        <div className="h-[420px] lg:h-auto min-h-[420px] rounded-2xl overflow-hidden border border-slate-100 shadow-sm bg-white">
          <CityMap
            center={coords ?? DEFAULT_CENTER}
            pickLocation={coords}
            onMapClick={(lat, lng) => setCoords([lat, lng])}
            height="100%"
          />
        </div>
      </form>
    </div>
  );
}
