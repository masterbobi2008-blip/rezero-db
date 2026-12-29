import { charactersQuery } from "../../api/page-queries";
import type { NamesSearch } from "../names/address";
import { NamesLive } from "../names/NamesLive";
import { characterWords } from "./words";

/** Characters on the server's answer (phase 54): `GET /views/characters`. */
export function CharactersLive({ search }: { search: NamesSearch }) {
  return <NamesLive words={characterWords} options={charactersQuery} search={search} />;
}
