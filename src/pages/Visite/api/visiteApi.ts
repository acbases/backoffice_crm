import axios from "axios";

// POST Visite
export type VisitePayload = {
  idclient: number;
  idutilisateur: number;
  idcategorie: number;
  date: string;
  statut: number;
  type: number;
  idtype: number;
  object: string;
};

export type VisiteResponse = VisitePayload & {
  id: number; // Assuming the response includes an ID after creation
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "",
});

export async function createVisite(payload: VisitePayload) {
  console.log(payload)
  const { data } = await api.post<VisiteResponse>("/visite", payload);
  return data;
}

// GET all visites
export type VisiteItem = {
  id: number;
  date: string;
  statut: number;
  type: number;
  idtype: number;
  delete: boolean;
  created_at: string;
  updated_at: string;
  object: string | null;
  client: {
    id: number;
    nom: string;
    latitude: string;
    longitude: string;
    zone: string;
    quartier: string;
    idagence: number;
    idcategorie: number;
    status_qrcode: boolean;
    categorie_client: {
      id: number;
      intitule: string;
      statut: string;
    };
  };
  categorie_visite: {
    id: number;
    intitule: string;
  };
  type_visite: {
    id: number;
    nom: string;
  };
  utilisateur: {
    id: number;
    name: string;
    email: string;
    matricule: string;
    firstname: string;
    statut: boolean;
    role_crm: string;
  }
};
export async function getVisiteById(id: number) {
  const { data } = await api.get<VisiteItem>(`/visite/${id}`);
  return data;
}

export async function getVisiteByIdUser(id: number) {
  const { data } = await api.get<VisiteItem[]>(`/visiteByIdUtilisateur/${id}`);
  return data;
}

export async function getVisites() {
  const { data } = await api.get<VisiteItem[]>("/visite");
  return data;
}

export async function getVisitesActif() {
  const { data } = await api.get<VisiteItem[]>("/visites-actif");
  return data;
}

export type UpdateVisitePayload = Partial<{
  idclient: number;
  idutilisateur: number;
  idcategorie: number;
  date: string;
  statut: number;
  type: number;
  idtype: number;
  object: string;
}>;

export async function updateVisite(
  id: number,
  payload: UpdateVisitePayload
) {
  const { data } = await api.put<VisiteItem>(`/visite/${id}`, payload);
  return data;
}

// Transfère une visite (et tous ses rapports) vers un autre client
export async function changeClientVisite(
  id: number,
  idclient: number,
  matriculeModif: string
) {
  const { data } = await api.put<VisiteItem>(`/visite/${id}/client`, {
    idclient,
    matricule_modif: matriculeModif,
  });
  return data;
}

export async function deleteVisite(id: number) {
  const { data } = await api.post<VisiteItem>(`/visite/${id}/delete`);
  return data;
}



