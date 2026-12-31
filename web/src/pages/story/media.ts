// A story's cover and files (phase 38). A file goes from the browser straight to the private
// store with a token the media service gives for that one file (D6 DB3): ask for the token, send
// the bytes, have the service check them, then tell the API what the file is for. The page
// decides nothing about types or sizes: a refusal comes back in the server's words.
import { api, ApiProblem, type Schemas } from "../../api/client";

export type Purpose = Schemas["UploadRequest"]["purpose"];

/** The server's own words for why it said no. */
export class MediaRefused extends Error {}

/** What every call here does with a "no". */
export function failed(response: Response, problem: unknown): Error {
  if (
    response.status === 422 &&
    typeof problem === "object" &&
    problem !== null &&
    "detail" in problem &&
    typeof problem.detail === "string"
  ) {
    return new MediaRefused(problem.detail);
  }
  return new ApiProblem(response.status);
}

/** Sends one file to the store and has it checked; the ID is the checked file's. */
export async function upload(purpose: Purpose, file: File): Promise<string> {
  const asked = await api.POST("/media/uploads", {
    body: { purpose, name: file.name.slice(0, 255), size: file.size },
  });
  if (asked.data === undefined) throw failed(asked.response, asked.error);
  const ticket = asked.data;
  const sent = await globalThis.fetch(ticket.url, {
    method: "PUT",
    headers: ticket.headers,
    body: file,
  });
  if (!sent.ok) throw new Error(`The store answered ${String(sent.status)}`);
  const done = await api.POST("/media/uploads/{ticket}/finish", {
    params: { path: { ticket: ticket.id } },
  });
  if (done.data === undefined) throw failed(done.response, done.error);
  return done.data.file;
}

export async function setCover(story: string, file: File): Promise<void> {
  await linkCover(story, await upload("cover", file));
}

/** Has the server fetch a picture from a link; it checks the bytes as it does an upload's. */
export async function fetchCover(url: string): Promise<string> {
  const { data, error, response } = await api.POST("/media/links", { body: { url } });
  if (data === undefined) throw failed(response, error);
  return data.file;
}

export async function setCoverFromLink(story: string, url: string): Promise<void> {
  await linkCover(story, await fetchCover(url));
}

async function linkCover(story: string, id: string): Promise<void> {
  const { response, error } = await api.PUT("/side-stories/{id}/cover", {
    params: { path: { id: story } },
    body: { file: id },
  });
  if (!response.ok) throw failed(response, error);
}

export async function removeCover(story: string): Promise<void> {
  const { response, error } = await api.DELETE("/side-stories/{id}/cover", {
    params: { path: { id: story } },
  });
  if (!response.ok) throw failed(response, error);
}

export async function attachFile(story: string, file: File): Promise<void> {
  // An empty file is refused by the service in words; the contract wants at least one byte.
  if (file.size === 0) throw new MediaRefused("That file is empty.");
  const id = await upload("attachment", file);
  const { response, error } = await api.POST("/side-stories/{id}/files", {
    params: { path: { id: story } },
    body: { file: id },
  });
  if (!response.ok) throw failed(response, error);
}

export async function removeFile(story: string, file: string): Promise<void> {
  const { response, error } = await api.DELETE("/side-stories/{id}/files/{fileId}", {
    params: { path: { id: story, fileId: file } },
  });
  if (!response.ok) throw failed(response, error);
}

/** Whether the store no longer holds a file the story lists. */
export async function isMissing(file: string): Promise<boolean> {
  const { data, error, response } = await api.GET("/media/files/{id}/status", {
    params: { path: { id: file } },
  });
  if (data === undefined) throw failed(response, error);
  return data.missing;
}
