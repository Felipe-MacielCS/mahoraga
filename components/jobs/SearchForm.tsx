"use client";

import { Search } from "lucide-react";
import { useActionState, useState } from "react";
import { type FindJobsState, findJobs, type PreferencesState, savePreferences } from "@/app/actions/jobs";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormMessage } from "@/components/ui/FormMessage";
import { Tag } from "@/components/ui/Tag";
import { TextField } from "@/components/ui/TextField";
import { WheelLoader } from "@/components/ui/WheelLoader";
import { ROLE_KIND_LABELS, ROLE_KINDS, type RoleKind } from "@/lib/jobs/constants";
import { jobMessage } from "@/lib/jobs/messages";
import type { Preferences } from "@/lib/jobs/schemas";

// Preferences (US4) and Find jobs (US1) in one form: the preferences shown
// are saved before the search runs, so a search always uses what the user
// sees. "Save preferences" saves without searching.

type Props = { preferences: Preferences; searchesLeft: number; disabled: boolean };

export function SearchForm({ preferences, searchesLeft, disabled }: Props) {
  const [location, setLocation] = useState(preferences.location ?? "");
  const [includeRemote, setIncludeRemote] = useState(preferences.includeRemote);
  const [remoteOnly, setRemoteOnly] = useState(preferences.remoteOnly);
  const [roleKinds, setRoleKinds] = useState<RoleKind[]>(preferences.roleKinds);

  const [searchState, search, searching] = useActionState<FindJobsState, FormData>(findJobs, null);
  const [saveState, save, saving] = useActionState<PreferencesState, FormData>(savePreferences, null);
  const state = searching || saving ? null : (saveState && !saveState.ok ? saveState : searchState);
  const failure = state && !state.ok ? state : null;
  const locationError = failure?.fieldErrors?.location;
  const message = failure && !failure.fieldErrors ? jobMessage(failure.code, { resetsAt: failure.resetsAt }) : null;

  const toggle = (kind: RoleKind) => setRoleKinds((kinds) => (kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind]));

  return (
    <form action={search} noValidate className="flex max-w-reading flex-col gap-5 rounded-md bg-surface-2 p-5">
      <h2 className="m-0 text-h3">What you&apos;re looking for</h2>
      <TextField
        name="location"
        label="Location"
        value={location}
        onChange={(event) => setLocation(event.target.value)}
        error={locationError}
        hint={remoteOnly ? "Ignored while Remote only is on." : "A city, region or country, as job postings write it. Leave empty for anywhere."}
        autoComplete="off"
        maxLength={100}
      />
      <div className="flex flex-wrap gap-5">
        <Checkbox
          name="includeRemote"
          label="Include remote jobs"
          checked={includeRemote || remoteOnly}
          disabled={remoteOnly}
          onChange={(event) => setIncludeRemote(event.target.checked)}
        />
        {/* A disabled checkbox isn't submitted; keep the value while Remote only is on. */}
        {remoteOnly ? <input type="hidden" name="includeRemote" value="on" /> : null}
        <Checkbox name="remoteOnly" label="Remote only" checked={remoteOnly} onChange={(event) => setRemoteOnly(event.target.checked)} />
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-label text-fg-1">Kind of work</legend>
        <div className="flex flex-wrap gap-2">
          {ROLE_KINDS.map((kind) => (
            <Tag key={kind} selected={roleKinds.includes(kind)} onClick={() => toggle(kind)}>
              {ROLE_KIND_LABELS[kind]}
            </Tag>
          ))}
        </div>
        <span className="text-small text-fg-2">None selected means any kind.</span>
        {roleKinds.map((kind) => (
          <input key={kind} type="hidden" name="roleKinds" value={kind} />
        ))}
      </fieldset>

      {message ? <FormMessage tone="error">{message}</FormMessage> : null}
      {saveState?.ok && !saving && !searching ? <FormMessage tone="info">Preferences saved.</FormMessage> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" icon={<Search strokeWidth={1.75} />} disabled={disabled || searching || saving || searchesLeft === 0}>
          Find jobs
        </Button>
        <Button type="submit" variant="secondary" size="lg" formAction={save} disabled={searching || saving}>
          Save preferences
        </Button>
        {Number.isFinite(searchesLeft) ? (
          <span className="text-small text-fg-2">{searchesLeft === 1 ? "1 search left today" : `${searchesLeft} searches left today`}</span>
        ) : null}
      </div>
      {searching ? (
        <div className="flex items-center gap-3">
          <WheelLoader size={32} label="Searching for jobs" />
          <p className="m-0 text-small text-fg-2">Adapting to your profile… Mahoraga gathers postings and the AI reviews them in up to 3 rounds. This can take up to a minute.</p>
        </div>
      ) : null}
    </form>
  );
}
