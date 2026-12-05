import { formatDateTime } from "@/lib/data";
import { CopyButton } from "./copy-button";

const FRESH_MS = 2 * 60 * 1000;

export type RunRow = {
  id: number;
  status: "running" | "succeeded" | "failed";
  error: string | null;
  image_id: number | null;
  created_at: string;
  finished_at: string | null;
};
export type ResponseRow = {
  id: number;
  request_id: number;
  step_order: number;
  model: string;
  prompt: string;
  response: string | null;
  error: string | null;
  latency_ms: number | null;
};
type Media = { url?: string; description: string | null; captions: { id: number; text: string }[] };

const badge = {
  succeeded: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  failed: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  running: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};
const pre =
  "max-h-56 overflow-auto whitespace-pre-wrap break-words rounded bg-gray-50 p-2 font-mono text-xs dark:bg-gray-950";

function seconds(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`;
}

// Every run of the chain, newest first, with each step's real prompt and output.
export function RunHistory({
  runs,
  responses,
  media,
  stepNames,
}: {
  runs: RunRow[];
  responses: ResponseRow[];
  media: Map<number, Media>;
  stepNames: Map<number, string>;
}) {
  const failed = runs.filter((r) => r.status === "failed").length;
  return (
    <section className="space-y-3" aria-labelledby="run-history">
      <div>
        <h2 id="run-history" tabIndex={-1} className="scroll-mt-6 text-lg font-semibold">
          Run history ({runs.length})
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Every run, including failed ones{failed ? ` (${failed} failed)` : ""}. Open a run to see what each step
          was actually sent and what it returned.
        </p>
      </div>
      <ol className="space-y-3">
        {runs.map((run, i) => {
          const steps = responses.filter((r) => r.request_id === run.id);
          const total = steps.reduce((sum, s) => sum + (s.latency_ms ?? 0), 0);
          const brokenStep = steps.find((s) => s.error);
          const m = run.image_id ? media.get(run.image_id) : undefined;
          // eslint-disable-next-line react-hooks/purity -- server component: rendered once per request
          const fresh = i === 0 && Date.now() - new Date(run.finished_at ?? run.created_at).getTime() < FRESH_MS;
          return (
            <li key={run.id} className="animate-rise-in" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <details
                open={i === 0}
                className={`group rounded-xl border bg-white transition-colors hover:border-blue-400 dark:bg-gray-900 ${fresh ? "animate-flash border-blue-500" : "border-gray-200 dark:border-gray-800"}`}
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-4">
                  <span aria-hidden className="text-gray-400 transition-transform duration-200 group-open:rotate-90">▶</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[run.status]}`}>
                    {run.status}
                  </span>
                  <span className="font-medium">Run #{run.id}</span>
                  {fresh && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">New</span>}
                  <span className="text-sm text-gray-500">
                    {formatDateTime(run.created_at)} · {steps.length} step{steps.length === 1 ? "" : "s"}
                    {total ? ` · ${seconds(total)}` : ""}
                  </span>
                  {brokenStep && (
                    <span className="text-sm text-red-600 dark:text-red-400">Broke at step {brokenStep.step_order}</span>
                  )}
                  {m && <span className="text-sm text-gray-500">· {m.captions.length} captions</span>}
                </summary>

                <div className="run-body space-y-4 border-t border-gray-200 p-4 dark:border-gray-800">
                  {run.error && (
                    <p role="note" className="rounded bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
                      {run.error}
                    </p>
                  )}

                  <ol className="space-y-3">
                    {steps.map((s) => (
                      <li
                        key={s.id}
                        className={`space-y-2 rounded-lg border p-3 ${s.error ? "border-red-300 dark:border-red-800" : "border-gray-200 dark:border-gray-800"}`}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                            {s.step_order}
                          </span>
                          <span className="font-medium">{stepNames.get(s.step_order) ?? `Step ${s.step_order}`}</span>
                          <span className="text-gray-500">
                            {s.model}
                            {s.latency_ms != null && ` · ${seconds(s.latency_ms)}`}
                          </span>
                        </div>
                        <div className="grid gap-2 md:grid-cols-2">
                          <div>
                            <div className="mb-1 flex items-center justify-between">
                              <p className="text-xs font-semibold uppercase text-gray-500">Prompt sent</p>
                              <CopyButton text={s.prompt} label={`step ${s.step_order} prompt`} />
                            </div>
                            <pre className={pre}>{s.prompt}</pre>
                          </div>
                          <div>
                            <div className="mb-1 flex items-center justify-between">
                              <p className="text-xs font-semibold uppercase text-gray-500">{s.error ? "Error" : "Output"}</p>
                              <CopyButton
                                text={s.error ?? s.response ?? ""}
                                label={`step ${s.step_order} ${s.error ? "error" : "output"}`}
                              />
                            </div>
                            <pre className={`${pre} ${s.error ? "text-red-700 dark:text-red-300" : ""}`}>
                              {s.error ?? s.response ?? "(empty)"}
                            </pre>
                          </div>
                        </div>
                      </li>
                    ))}
                    {!steps.length && <p className="text-sm text-gray-500">No step logs were recorded for this run.</p>}
                  </ol>

                  {m && (
                    <div className="grid gap-3 md:grid-cols-[200px_1fr]">
                      {m.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.url} alt={m.description ?? ""} className="aspect-video w-full rounded-lg object-cover" />
                      ) : (
                        <div className="flex aspect-video items-center justify-center rounded-lg bg-gray-100 text-xs text-gray-500 dark:bg-gray-800">
                          File missing
                        </div>
                      )}
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-gray-500">
                          Final captions (image #{run.image_id})
                        </p>
                        <ul className="space-y-1 text-sm">
                          {m.captions.map((c) => (
                            <li key={c.id} className="rounded bg-gray-50 px-2 py-1 dark:bg-gray-800">
                              {c.text}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      {!runs.length && <p className="text-sm text-gray-500">This chain hasn&apos;t been run yet.</p>}
    </section>
  );
}
