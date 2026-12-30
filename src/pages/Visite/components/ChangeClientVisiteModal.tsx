import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import type { ClientItem } from "@/pages/Clients/api/clientApi";
import { changeClientVisite, type VisiteItem } from "../api/visiteApi";
import { useCurrentUser } from "@/hooks/useCurrentUser";

interface ChangeClientVisiteModalProps {
    visite: VisiteItem;
    clients: ClientItem[];
    onClose: () => void;
    onSuccess: () => void;
}

const ChangeClientVisiteModal = ({ visite, clients, onClose, onSuccess }: ChangeClientVisiteModalProps) => {
    const [search, setSearch] = useState("");
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const { user } = useCurrentUser();

    const filteredClients = useMemo(() => {
        const term = search.trim().toLowerCase();
        return clients
            .filter((client) => client.id !== visite.client?.id)
            .filter((client) => !term || client.nom.toLowerCase().includes(term));
    }, [clients, search, visite.client?.id]);

    const selectedClient = clients.find((client) => client.id === selectedId);

    const handleSubmit = async () => {
        if (!selectedId) return;
        if (!user?.matricule) {
            setError("Utilisateur connecté introuvable : impossible de tracer la modification.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await changeClientVisite(visite.id, selectedId, user.matricule);
            onSuccess();
        } catch (err) {
            console.error("Erreur lors du changement de client :", err);
            setError("Impossible de changer le client de cette visite.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.5 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-black z-[60]"
            />
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none"
            >
                <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl pointer-events-auto">
                    <div className="flex items-center justify-between border-b border-gray-200 p-5">
                        <h3 className="text-lg font-semibold text-gray-900">
                            Changer le client de la visite #{visite.id}
                        </h3>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <div className="flex min-h-0 flex-col gap-3 p-5">
                        <p className="text-sm text-gray-600">
                            Client actuel :{" "}
                            <span className="font-medium text-gray-900">
                                {visite.client?.nom ?? "Client inconnu"}
                            </span>
                        </p>

                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher un client..."
                            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />

                        <ul className="min-h-0 max-h-72 overflow-y-auto rounded-md border border-gray-200">
                            {filteredClients.length === 0 ? (
                                <li className="px-3 py-2 text-sm text-gray-500">Aucun client trouvé.</li>
                            ) : (
                                filteredClients.map((client) => (
                                    <li key={client.id}>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedId(client.id)}
                                            className={`w-full px-3 py-2 text-left text-sm transition-colors ${
                                                selectedId === client.id
                                                    ? "bg-blue-100 text-blue-800"
                                                    : "text-gray-800 hover:bg-gray-50"
                                            }`}
                                        >
                                            <span className="font-medium">{client.nom}</span>
                                            {client.zone ? (
                                                <span className="ml-2 text-xs text-gray-500">{client.zone}</span>
                                            ) : null}
                                        </button>
                                    </li>
                                ))
                            )}
                        </ul>

                        {selectedClient ? (
                            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                La visite et tous ses rapports seront transférés vers{" "}
                                <span className="font-semibold">{selectedClient.nom}</span>.
                            </p>
                        ) : null}

                        {error ? <p className="text-sm text-red-600">{error}</p> : null}
                    </div>

                    <div className="flex justify-end gap-2 border-t border-gray-200 p-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                        >
                            Annuler
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={!selectedId || saving}
                            className="rounded-lg bg-blue-200 px-4 py-2 text-sm font-medium hover:bg-blue-300 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {saving ? "Enregistrement..." : "Valider"}
                        </button>
                    </div>
                </div>
            </motion.div>
        </>
    );
};

export default ChangeClientVisiteModal;
