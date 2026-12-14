import { describe, expect, it } from "vitest";
import { fromClient, fromVisit, toClient, toVisit, type ClientRow, type VisitRow } from "./supabase-mapping";

describe("supabase mapping", () => {
  it("round-trips a client", () => {
    const row: ClientRow = {
      id: "c1", first_name: "Camille", last_name: "Exemple", email: "camille@example.com", phone: null, birth_date: "1990-05-04",
      notes: "", marketing_consent: true, consent_date: "2026-01-01", source: "manuel", created_at: "2026-01-01T00:00:00Z", deleted_at: null,
    };
    expect(fromClient(toClient(row))).toEqual(row);
  });

  it("reads numeric prices and only writes the fields given", () => {
    const row: VisitRow = { id: "v1", client_id: "c1", prestation_id: "p", date: "2026-12-01", type: "procedure", price: "250.00", notes: "", source: "manuel" };
    expect(toVisit(row).price).toBe(250);
    expect(fromVisit({ date: "2026-12-02" })).toEqual({ date: "2026-12-02" });
  });
});
