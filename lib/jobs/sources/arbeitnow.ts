import { z } from "zod";
import { htmlToText } from "../html-to-text";
import { roleKindFrom } from "../role-kind";
import { type JobSource, normalize, toDate } from "../types";
import { badResponse, mapItems, numberOrString, optionalText, parseJson } from "./shared";

// Arbeitnow (research.md §R1): a paged feed,
// `GET www.arbeitnow.com/api/job-board-api?page={n}`. Page 1 is the cached
// pool; a search may ask for the next page once when it runs out of
// candidates (research.md §R6).

const responseSchema = z.looseObject({
  data: z.array(z.unknown()),
  links: z.looseObject({ next: optionalText }).nullish(),
});

const jobSchema = z.looseObject({
  slug: optionalText,
  company_name: optionalText,
  title: optionalText,
  description: optionalText,
  remote: z.boolean().nullish(),
  url: optionalText,
  job_types: z.array(z.string()).nullish(),
  location: optionalText,
  created_at: numberOrString,
});

export const arbeitnow: JobSource = {
  id: "arbeitnow",
  kind: "remote_board",
  host: "www.arbeitnow.com",
  async fetchBoard(_board, http, now, page = 1) {
    const response = await http.get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
    if (!response.ok) return response;
    const parsed = responseSchema.safeParse(parseJson(response.body));
    if (!parsed.success) return badResponse;

    const mapped = mapItems(parsed.data.data, jobSchema, (job) => {
      if (!job.slug) return null;
      return normalize(
        {
          source: "arbeitnow",
          board: null,
          externalId: job.slug,
          title: job.title,
          company: job.company_name,
          location: job.location,
          remote: job.remote === true,
          roleKind: roleKindFrom(job.job_types ?? [], job.title),
          postedAt: toDate(job.created_at, "s"),
          url: job.url,
          description: htmlToText(job.description ?? ""),
        },
        now,
      );
    });
    return { ok: true, ...mapped, hasMore: Boolean(parsed.data.links?.next) };
  },
};
