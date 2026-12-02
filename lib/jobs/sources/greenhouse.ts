import { z } from "zod";
import { htmlToText } from "../html-to-text";
import { roleKindFrom } from "../role-kind";
import { type JobSource, normalize, toDate } from "../types";
import { badResponse, mapItems, numberOrString, optionalText, parseJson } from "./shared";

// Greenhouse job boards (research.md §R1): one company board per request,
// `GET boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`.
// `content` is HTML-escaped HTML. The list's `first_published` is the publish
// date (T000); `updated_at` is the fallback.

const responseSchema = z.looseObject({ jobs: z.array(z.unknown()) });

const jobSchema = z.looseObject({
  id: numberOrString,
  title: optionalText,
  absolute_url: optionalText,
  location: z.looseObject({ name: optionalText }).nullish(),
  first_published: optionalText,
  updated_at: optionalText,
  content: optionalText,
  company_name: optionalText,
});

export const greenhouse: JobSource = {
  id: "greenhouse",
  kind: "company_board",
  host: "boards-api.greenhouse.io",
  async fetchBoard(board, http, now) {
    const response = await http.get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs?content=true`);
    if (!response.ok) return response;
    const parsed = responseSchema.safeParse(parseJson(response.body));
    if (!parsed.success) return badResponse;

    return {
      ok: true,
      ...mapItems(parsed.data.jobs, jobSchema, (job) => {
        if (job.id === null || job.id === undefined) return null;
        const location = job.location?.name ?? null;
        return normalize(
          {
            source: "greenhouse",
            board: board.token,
            externalId: String(job.id),
            title: job.title,
            company: board.company ?? job.company_name,
            location,
            remote: /\bremote\b/i.test(location ?? ""),
            roleKind: roleKindFrom([], job.title),
            postedAt: toDate(job.first_published, "iso") ?? toDate(job.updated_at, "iso"),
            url: job.absolute_url,
            description: htmlToText(job.content ?? ""),
          },
          now,
        );
      }),
    };
  },
};
