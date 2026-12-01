export type MemberEditorial = {
  title: string;
  location: string;
  theme: string;
  preacher: string;
  bibleReferences: string;
  summary: string;
  photoUrl: string;
  photoAuthorized: boolean;
  recordingUrl: string;
  published: boolean;
  revision: number;
};

export type MemberProgramItem = {
  id: string;
  start: string;
  end: string;
  type: "culto" | "evento";
  title: string;
  location: string;
  theme: string;
  preacher: string;
  bibleReferences: string;
  summary: string;
  photoUrl: string | null;
  recordingUrl: string | null;
};

export type MemberContact = { name: string; phone: string; email: string };

export type MemberHome = {
  congregation: string;
  nextService: MemberProgramItem | null;
  events: MemberProgramItem[];
  history: MemberProgramItem[];
  contact: MemberContact | null;
};

export type MemberEdition = {
  eventId: string;
  start: string;
  type: "culto" | "evento";
  editorial: MemberEditorial;
};
