import { useState } from "react";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import "./parts.css";

// Setting a cover, on a story's page and on a volume's (phases 38 and 76).

/** The pictures the picker offers. The server decides what is allowed, by the file's bytes. */
export const pictures = ["image/jpeg", "image/png", "image/webp"];

/** The one field behind "From a link". The server says what is wrong with a link. */
export function LinkForm({
  onCoverLink,
  onDone,
}: {
  /** Resolves to what is wrong with the link, or to nothing when the cover is set. */
  onCoverLink: (url: string) => Promise<string | undefined>;
  onDone: () => void;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const send = async () => {
    if (asking) return;
    if (url.trim() === "") {
      setError("Paste a link to a picture.");
      return;
    }
    setAsking(true);
    setError(undefined);
    const wrong = await onCoverLink(url.trim());
    setAsking(false);
    if (wrong === undefined) onDone();
    else setError(wrong);
  };
  return (
    <form
      className="st-link-form"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <TextField
        label="Link to a picture"
        hint="A JPEG, PNG or WebP, up to 10 MB."
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={url}
        onChange={(next) => {
          setUrl(next);
          setError(undefined);
        }}
        error={error}
      />
      <Button type="submit" variant="primary" isPending={asking}>
        Set cover
      </Button>
    </form>
  );
}
