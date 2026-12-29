import { locationsQuery } from "../../api/page-queries";
import type { NamesSearch } from "../names/address";
import { NamesLive } from "../names/NamesLive";
import { placeWords } from "./words";

/** Locations on the server's answer (phase 56): `GET /views/locations`. */
export function LocationsLive({ search }: { search: NamesSearch }) {
  return <NamesLive words={placeWords} options={locationsQuery} search={search} />;
}
