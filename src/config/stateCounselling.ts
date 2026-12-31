/**
 * How each state fills its own engineering seats, for states whose closing ranks the app does not have.
 * "jee": on JEE Main; "both": JEE Main and another way in; "own": the state's own exam or Class 12 marks.
 * Rules change: check every year before counselling. Read on 31 December 2026 (Shiksha's state-wise list and the official sites).
 */
export type StateRoute = { by: "jee" | "both" | "own"; name: string; url?: string };
export const STATE_ROUTES: Record<string, StateRoute> = {
  "Uttar Pradesh": { by: "jee", name: "UPTAC", url: "https://uptac.admissions.nic.in" },
  Haryana: { by: "jee", name: "HSTES", url: "https://hstes.org.in" },
  Jharkhand: { by: "jee", name: "JCECEB", url: "https://jceceb.jharkhand.gov.in" },
  Chandigarh: { by: "jee", name: "JAC Chandigarh" },
  Uttarakhand: { by: "both", name: "Uttarakhand B.Tech counselling" },
  Rajasthan: { by: "both", name: "REAP" },
  "West Bengal": { by: "both", name: "WBJEE", url: "https://wbjeeb.nic.in" },
  Maharashtra: { by: "both", name: "MHT-CET CAP", url: "https://cetcell.mahacet.org" },
  Karnataka: { by: "own", name: "KCET" },
  "Andhra Pradesh": { by: "own", name: "AP EAPCET" },
  Telangana: { by: "own", name: "TG EAPCET" },
  Kerala: { by: "own", name: "KEAM" },
  "Tamil Nadu": { by: "own", name: "TNEA" },
};
