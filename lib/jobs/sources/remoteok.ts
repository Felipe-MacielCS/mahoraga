import { z } from "zod";
import { htmlToText } from "../html-to-text";
import { roleKindFrom } from "../role-kind";
import { type JobSource, normalize, toDate } from "../types";
import { badResponse, mapItems, numberOrString, optionalText, parseJson } from "./shared";

// Remote OK (research.md §R1): the whole feed in one request,
// `GET remoteok.com/api`. The first element is the legal notice (link back to
// the job on Remote OK, with follow, and name Remote OK as the source). Every
// job on it is remote.

const jobSchema = z.looseObject({
  id: numberOrString,
  epoch: numberOrString,
  company: optionalText,
  position: optionalText,
  tags: z.array(z.string()).nullish(),
  description: optionalText,
  location: optionalText,
  url: optionalText,
});

export const remoteok: JobSource = {
  id: "remoteok",
  kind: "remote_board",
  host: "remoteok.com",
  async fetchBoard(_board, http, now) {
    const response = await http.get("https://remoteok.com/api");
    if (!response.ok) return response;
    const parsed = z.array(z.unknown()).safeParse(parseJson(response.body));
    if (!parsed.success) return badResponse;

    return {
      ok: true,
      ...mapItems(parsed.data.slice(1), jobSchema, (job) => {
        if (job.id === null || job.id === undefined) return null;
        return normalize(
          {
            source: "remoteok",
            board: null,
            externalId: String(job.id),
            title: job.position,
            company: job.company,
            location: job.location,
            remote: true,
            roleKind: roleKindFrom(job.tags ?? [], job.position),
            postedAt: toDate(job.epoch, "s"),
            url: job.url,
            description: htmlToText(job.description ?? ""),
          },
          now,
        );
      }),
    };
  },
};
