import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams, useParams } from "react-router-dom";
import type { ClientsContext } from "../Clients";
import ClientFilters from "../components/ClientFilters";
import { getAllClients, deleteClient, type ClientItem } from "../api/clientApi";

import { getAgences, type agencetItem } from "../api/agenceApi";
import { getCategorieClients, type categorieClientItem } from "../api/categorieClientApi";
import { getQuartiers } from "../api/quartierApi";
import { getZones } from "../api/zoneApi";
import ClientInfoModal from "../components/ClientInfoModal";
import { SquareArrowOutUpRight, File, Trash2 } from "lucide-react";
import { exportClientsToExcel } from "../utils/exportClientsToExcel";
import { getVisites, getVisiteByIdUser } from "@/pages/Visite/api/visiteApi";
import { getRapportB2BByIdVisite, getRapportRetailByIdVisite } from "@/pages/Visite/api/rapportVisiteApi";
import { useCurrentUser } from "@/hooks/useCurrentUser";

type QrCodeFilter = "all" | "with" | "without";

const normalizeText = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase();

const getQuartierLabel = (quartier: ClientItem["quartier"]) =>
  quartier && typeof quartier === "object" ? quartier.intitule : quartier;

export default function ListeClient() {
  // client states
  
  const { clients, loading, loadClients } = useOutletContext<ClientsContext>();
  const [error] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);

  // dernière visite effectuée par client
  const { user, isAdmin } = useCurrentUser();
  const [derniereVisiteByClient, setDerniereVisiteByClient] = useState<Map<number, string>>(new Map());

  useEffect(() => {
    if (!user || clients.length === 0) return;

    const loadDernieresVisites = async () => {
      try {
        const visites = isAdmin ? await getVisites() : await getVisiteByIdUser(user.id);

        // dernière visite effectuée (par date de visite) pour chaque client
        const derniereVisiteByClientId = new Map<number, (typeof visites)[number]>();
        visites.forEach((visite) => {
          if (visite.statut !== 1 || !visite.date || !visite.client?.id) return;
          const current = derniereVisiteByClientId.get(visite.client.id);
          if (!current || new Date(visite.date) > new Date(current.date)) {
            derniereVisiteByClientId.set(visite.client.id, visite);
          }
        });

        // la date affichée est celle du rapport (B2B ou retail) de cette visite
        const entries = await Promise.all(
          Array.from(derniereVisiteByClientId.entries()).map(async ([clientId, visite]) => {
            const client = clients.find((c) => c.id === clientId);
            const isB2B = client?.categorie_client?.statut === "B2B";

            const rapport = isB2B
              ? await getRapportB2BByIdVisite(visite.id).catch(() => null)
              : await getRapportRetailByIdVisite(visite.id).catch(() => null);

            return [clientId, rapport?.created_at ?? null] as const;
          })
        );

        const map = new Map<number, string>();
        entries.forEach(([clientId, date]) => {
          if (date) map.set(clientId, date);
        });

        setDerniereVisiteByClient(map);
      } catch {
        // Pas bloquant : la colonne restera vide si les visites ne chargent pas.
      }
    };

    loadDernieresVisites();
  }, [user, isAdmin, clients]);

  // filters data state
  const [agenceOptions, setAgenceOptions] = useState<agencetItem[]>([]);
  const [zoneOptions, setZoneOptions] = useState<string[]>([]);
  const [quartierOptions, setQuartierOptions] = useState<string[]>([]);
  const [categorieOptions, setCategorieOptions] = useState<categorieClientItem[]>([]);
  // loading filters
  useEffect(() => {
    const loadFilters = async () => {
      try {
        const [agences, zones, quartiers, categories] = await Promise.all([
          getAgences(),
          getZones(),
          getQuartiers(),
          getCategorieClients(),
        ]);

        setAgenceOptions(agences);
        setZoneOptions(zones);
        setQuartierOptions(quartiers);
        setCategorieOptions(categories);
      } catch {
        // Keep the list usable even if filter metadata fails to load.
      }
    };
    loadFilters();
  }, []);

  const [searchParams, setSearchParams] = useSearchParams();
  const qrCodeFilter =
    (searchParams.get("qrcode") as QrCodeFilter) ?? "all";
  const agenceFilter = searchParams.get("agence") ?? "";
  const zoneFilter = searchParams.get("zone") ?? "";
  const quartierFilter = searchParams.get("quartier") ?? "";
  const categorieFilter = searchParams.get("categorie") ?? "";
  const nomFilter = searchParams.get("nom") ?? "";
  const idFilter = searchParams.get("id") ?? "";
  
  const updateFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    setSearchParams(params);
  };

  // client filter handling
  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      if (qrCodeFilter === "with" && !client.status_qrcode) {
        return false;
      }
      if (qrCodeFilter === "without" && client.status_qrcode) {
        return false;
      }

      if (
        agenceFilter &&
        normalizeText(client.agence?.intitule) !== normalizeText(agenceFilter)
      ) {
        return false;
      }

      if (zoneFilter && normalizeText(client.zone) !== normalizeText(zoneFilter)) {
        return false;
      }

      if (
        quartierFilter &&
        normalizeText(getQuartierLabel(client.quartier)) !== normalizeText(quartierFilter)
      ) {
        return false;
      }

      if (
        categorieFilter &&
        normalizeText(client.categorie_client?.intitule) !== normalizeText(categorieFilter)
      ) {
        return false;
      }

      if (nomFilter) {
        const regex = new RegExp(nomFilter.trim().split(/\s+/).join(".*"), "i");
        if (!regex.test(normalizeText(client.nom))) {
          return false;
        }
      }

      if (idFilter) {
        const regex = new RegExp(idFilter.trim().split(/\s+/).join(".*"), "i");
        if (!regex.test(normalizeText(client.id?.toString()))) {
          return false;
        }
      }

      return true;
    });
  }, [agenceFilter, categorieFilter, clients, qrCodeFilter, quartierFilter, zoneFilter, nomFilter, idFilter]);

  // qr code counts and open qr code 
  const withQrCodeCount = useMemo(
    () => clients.filter((client) => client.status_qrcode).length,
    [clients]
  );
  const withoutQrCodeCount = useMemo(
    () => clients.filter((client) => !client.status_qrcode).length,
    [clients]
  );

  const navigate = useNavigate();
  const openQrCode = (id: number) => {
    navigate(`../${id}/qr-code`);
  };
  const handleOpenMap = () => {
    navigate(`../maps?${searchParams.toString()}`);
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      // export de tous les clients (actifs et inactifs) avec leur statut
      const allClients = await getAllClients();
      setExportProgress({ done: 0, total: allClients.length });
      await exportClientsToExcel(allClients, (done, total) =>
        setExportProgress({ done, total })
      );
    } catch (err) {
      console.error("Erreur lors de l'extraction Excel :", err);
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Voulez-vous vraiment supprimer ce client ?")) {
      return;
    }

    try {
      await deleteClient(id);
      await loadClients();
    } catch (error) {
      console.error("Erreur lors de la suppression :", error);
      alert("Erreur lors de la suppression du client.");
    }
  };

  // display handling with error
  if (loading)
    return (
      <div className="m-4 rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
        Loading clients...
      </div>
    );

  if (error)
    return (
      <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-600">
        {error}
      </div>
    );

  if (clients.length === 0)
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-sm text-gray-500">
        No clients found.
      </div>
    );

  // handling the id in url 
  const { id } = useParams();
  const selectedClientId = id ? Number(id) : null;

  // handle opening and closing the update modal
  const openUpdateModal = (id: number) => {
    navigate(`/client/liste/${id}${location.search}`);
  };
  const closeUpdateModal = () => {
    navigate(`/client/liste${location.search}`);
  };

  return (
    <div className="m-4 flex flex-col h-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex gap-6 border-b border-gray-200 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Liste des clients</h2>
        </div>
        {/* navigation to maps page */}
        <button
          onClick={handleOpenMap}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-blue-200 px-3 py-1.5 text-xs font-medium hover:bg-blue-300"
        >
          Voir sur la carte
        </button>

        <button
          type="button"
          onClick={handleExportExcel}
          disabled={exporting}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-green-200 px-3 py-1.5 text-xs font-medium hover:bg-green-300 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <File className="h-3.5 w-3.5" />
          {exporting
            ? `Extraction en cours... (${exportProgress?.done ?? 0}/${exportProgress?.total ?? 0})`
            : "Extraction Excel"}
        </button>

      </div>
      {/* filters ui component */}
      <div className="mt-4 ml-2">
        <ClientFilters
          qrCodeFilter={qrCodeFilter}
          setQrCodeFilter={(value) =>
            updateFilter("qrcode", value)
          }
          agenceFilter={agenceFilter}
          setAgenceFilter={(value) =>
            updateFilter("agence", value)
          }
          zoneFilter={zoneFilter}
          setZoneFilter={(value) =>
            updateFilter("zone", value)
          }
          quartierFilter={quartierFilter}
          setQuartierFilter={(value) =>
            updateFilter("quartier", value)
          }
          categorieFilter={categorieFilter}
          setCategorieFilter={(value) =>
            updateFilter("categorie", value)
          }
          nomFilter={nomFilter}
          setNomFilter={(value) =>
            updateFilter("nom", value)
          }
          idFilter={idFilter}
          setIdFilter={(value) =>
            updateFilter("id", value)
          }

          agenceOptions={agenceOptions}
          zoneOptions={zoneOptions}
          quartierOptions={quartierOptions}
          categorieOptions={categorieOptions}
          totalCount={clients.length}
          withQrCodeCount={withQrCodeCount}
          withoutQrCodeCount={withoutQrCodeCount}
        />
      </div>

      {/* desktop-laptop view */}
      <div className="hidden md:flex-1 md:block md:min-h-0 md:overflow-y-auto">
        <table className=" text-sm ml-4 mt-2" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-500">
              <th className=" px-2 py-3"></th>
              <th className=" px-2 py-3">ID</th>
              <th className=" px-2 py-3">Nom</th>
              <th className=" px-2 py-3">Agence</th>
              <th className=" px-2 py-3">Zone</th>
              <th className=" px-2 py-3">Quartier</th>
              <th className=" px-2 py-3">Categorie</th>
              <th className=" px-2 py-3">Avec Qr code</th>
              <th className=" px-2 py-3">Dernière visite</th>
              <th className=" px-2 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filteredClients.length === 0 ? (
              <tr>
                <td className="px-2 py-8 text-center text-sm text-gray-500" colSpan={9}>
                  No clients match the selected filters.
                </td>
              </tr>
            ) : null}
            {filteredClients.map((client) => {
              const quartierIntitule = getQuartierLabel(client.quartier);
              return (
                <tr key={client.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-2 py-3 flex gap-2 justify-center items-center">
                    <SquareArrowOutUpRight
                      onClick={() => openUpdateModal(client.id)}
                      className="w-[15px] h-[15px] text-gray-500 transition-all duration-200 ease-in-out hover:text-blue-600 hover:scale-110 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => openQrCode(client.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-200 px-3 py-1.5 text-xs font-medium hover:bg-blue-300"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="3" width="7" height="7" />
                        <rect x="14" y="3" width="7" height="7" />
                        <rect x="3" y="14" width="7" height="7" />
                        <rect x="14" y="14" width="3" height="3" />
                      </svg>
                      QR
                    </button>

                  </td>
                  <td className="px-2 py-3 font-medium text-gray-900">{client.id}</td>
                  <td className="px-2 py-3 font-medium text-gray-900">{client.nom}</td>
                  <td className="px-2 py-3 text-gray-500">{client.agence?.intitule ?? "—"}</td>
                  <td className="px-2 py-3 text-gray-500">{client.zone ?? "—"}</td>
                  <td className="px-2 py-3 text-gray-500">{quartierIntitule ?? "—"}</td>
                  <td className="px-2 py-3 text-gray-500">
                    {client.categorie_client?.intitule ?? "—"}
                  </td>

                  <td className="px-2 py-3">
                    <span
                      className={`rounded px-2 py-1 text-sm font-medium ${client.status_qrcode ? "bg-green-200" : "bg-red-200"
                        }`}
                    >
                      {client.status_qrcode ? "Oui" : "Non"}
                    </span>
                  </td>
                  <td className="px-2 py-3 text-gray-500">
                    {derniereVisiteByClient.has(client.id)
                      ? new Date(derniereVisiteByClient.get(client.id)!).toLocaleDateString("fr-FR")
                      : "—"}
                  </td>
                  <td className="px-2 py-3">
                    <button
                      onClick={() => handleDelete(client.id)}
                      className="p-2 text-red-600 rounded-md hover:bg-red-100 transition"
                      title="Supprimer"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {selectedClientId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
            <div className="relative h-[80vh] w-[70%] mx-32 overflow-y-auto rounded-xl bg-white shadow-xl">

              <button
                onClick={closeUpdateModal}
                className="absolute right-4 top-2 text-xl cursor-pointer text-red-500 hover:bg-red-200 rounded-full p-1 w-10 h-10 flex items-center justify-center"
              >
                ✕
              </button>

              <ClientInfoModal id={selectedClientId} onSuccess={closeUpdateModal} />
            </div>
          </div>
        )}
      </div>
      <div className="shrink-0 flex items-center justify-between border-t border-gray-200 bg-white px-5 py-3 text-sm text-gray-500">
        <span>{filteredClients.length} résultats</span>
        {/* <div className="flex items-center gap-1">
          <button className="rounded px-2 py-1 hover:bg-gray-100 disabled:opacity-40">‹</button>
          <span className="px-2">Page 1</span>
          <button className="rounded px-2 py-1 hover:bg-gray-100">›</button>
        </div> */}
      </div>
    </div>
  );
}
