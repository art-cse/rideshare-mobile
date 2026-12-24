import { expect, test } from "vitest";
import { filtroSipasNisjes, qytetetENisjes } from "../src/lib/filtri";

const lista = [{ id: "1", nisja: "Prishtinë" }, { id: "2", nisja: "Gjilan" }, { id: "3", nisja: " gjilan " }];

test("qytetet e nisjes shfaqen një herë dhe të renditura", () => {
  expect(qytetetENisjes(lista)).toEqual(["Gjilan", "Prishtinë"]);
});
test("filtri kthen vetëm nisjen e zgjedhur; bosh kthen të gjitha; qyteti i panjohur asnjë", () => {
  expect(filtroSipasNisjes(lista, "GJILAN").map(u => u.id)).toEqual(["2", "3"]);
  expect(filtroSipasNisjes(lista, " ")).toEqual(lista);
  expect(filtroSipasNisjes(lista, "Peje")).toEqual([]);
});
