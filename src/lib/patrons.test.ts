import { describe, expect, it } from "vitest";
import { suggestPatron } from "./patrons";

describe("riconoscimento del patrono locale", () => {
  it("riconosce San Jacopo il 25 luglio dall'indirizzo di La BotteGaia", () => {
    expect(suggestPatron("Via del Lastrone, 17 Pistoia")).toEqual({ city: "Pistoia", name: "San Jacopo", day: "07-25" });
  });
  it("riconosce comune, CAP e provincia senza distinzione di maiuscole", () => {
    expect(suggestPatron("Via del Lastrone 17, 51100 PISTOIA (PT), Italia")?.day).toBe("07-25");
  });
  it("non confonde via Roma con il comune di Roma", () => {
    expect(suggestPatron("Via Roma 17, Pistoia")?.city).toBe("Pistoia");
    expect(suggestPatron("Via Roma")).toBeNull();
  });
  it("lascia vuoto il patrono di un comune non in archivio", () => {
    expect(suggestPatron("Via Roma 17, Comune sconosciuto")).toBeNull();
    expect(suggestPatron(null)).toBeNull();
  });
  it("gestisce apostrofi e accenti nei comuni", () => {
    expect(suggestPatron("Via Verdi 5, L’Aquila AQ")?.day).toBe("06-10");
    expect(suggestPatron("Forlì")?.day).toBe("02-04");
  });
});