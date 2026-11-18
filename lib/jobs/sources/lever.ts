import { z } from "zod";
import { htmlToText } from "../html-to-text";
import { roleKindFrom } from "../role-kind";
import { type JobSource, normalize, toDate } from "../types";
import { badResponse, mapItems, numberOrString, optionalText, parseJson } from "./shared";

// Lever postings (research.md §R1): one company site per request,
// `GET api.lever.co/v0/postings/{site}?mode=json`. The description is built
// from `descriptionPlain`, each list's heading and items, and `additionalPlain`.

const listSchema = z.looseObject({ text: optionalText, content: optionalText });

const postingSchema = z.looseObject({
  id: optionalText,
  text: optionalText,
  hostedUrl: optionalText,
  createdAt: numberOrString,
  workplaceType: optionalText,
  categories: z.looseObject({ commitment: optionalText, location: optionalText }).nullish(),
  descriptionPlain: optionalText,
  lists: z.array(listSchema).nullish(),
  additionalPlain: optionalText,
});

function describe(posting: z.infer<typeof postingSchema>): string {
  const lists = (posting.lists ?? []).map((list) => [list.text?.trim(), htmlToText(list.content ?? "")].filter(Boolean).join("\n"));
  return [posting.descriptionPlain?.trim(), ...lists, posting.additionalPlain?.trim()].filter(Boolean).join("\n\n");
}

export const lever: JobSource = {
  id: "lever",
  kind: "company_board",
  host: "api.lever.co",
  async fetchBoard(board, http, now) {
    const response = await http.get(`https://api.lever.co/v0/postings/${encodeURIComponent(board.token)}?mode=json`);
    if (!response.ok) return response;
    const parsed = z.array(z.unknown()).safeParse(parseJson(response.body));
    if (!parsed.success) return badResponse;

    return {
      ok: true,
      ...mapItems(parsed.data, postingSchema, (posting) => {
        if (!posting.id) return null;
        return normalize(
          {
            source: "lever",
            board: board.token,
            externalId: posting.id,
            title: posting.text,
            company: board.company,
            location: posting.categories?.location ?? null,
            remote: posting.workplaceType === "remote",
            roleKind: roleKindFrom([posting.categories?.commitment], posting.text),
            postedAt: toDate(posting.createdAt, "ms"),
            url: posting.hostedUrl,
            description: describe(posting),
          },
          now,
        );
      }),
    };
  },
};
