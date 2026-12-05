import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperadmin } from "@/lib/supabase/server";
import { signImageUrls } from "@/lib/data";
import { ChainForm, GenerateForm, StepEditor, AddStepForm } from "./controls";
import { RunHistory, type ResponseRow, type RunRow } from "./run-history";

const RUN_LIMIT = 20;

// A chain runs several LLM calls in one request; give it room on Vercel.
export const maxDuration = 300;

export type StepRow = {
  id: number;
  step_order: number;
  name: string;
  prompt_template: string;
  include_image: boolean;
};

export default async function ChainPage(props: PageProps<"/chains/[id]">) {
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) notFound();
  const { supabase } = await requireSuperadmin();

  const { data: chain } = await supabase
    .from("prompt_chains")
    .select("id, name, description")
    .eq("id", id)
    .maybeSingle();
  if (!chain) notFound();

  const [{ data: steps }, { data: runData }] = await Promise.all([
    supabase
      .from("prompt_chain_steps")
      .select("id, step_order, name, prompt_template, include_image")
      .eq("chain_id", id)
      .order("step_order"),
    // READ the latest runs, failed ones included, for the run history.
    supabase
      .from("generation_requests")
      .select("id, status, error, image_id, created_at, finished_at")
      .eq("chain_id", id)
      .order("id", { ascending: false })
      .limit(RUN_LIMIT),
  ]);
  const runs = (runData ?? []) as RunRow[];

  const runIds = runs.map((r) => r.id);
  const imageIds = runs.filter((r) => r.status === "succeeded" && r.image_id).map((r) => r.image_id as number);
  const [{ data: responses }, { data: images }, { data: captions }] = await Promise.all([
    runIds.length
      ? supabase
          .from("llm_responses")
          .select("id, request_id, step_order, model, prompt, response, error, latency_ms")
          .in("request_id", runIds)
          .order("step_order")
      : Promise.resolve({ data: [] }),
    imageIds.length
      ? supabase.from("images").select("id, storage_path, description").in("id", imageIds)
      : Promise.resolve({ data: [] }),
    imageIds.length
      ? supabase.from("captions").select("id, image_id, text").in("image_id", imageIds).order("id")
      : Promise.resolve({ data: [] }),
  ]);
  const urls = await signImageUrls(supabase, (images ?? []).map((i) => i.storage_path));
  const media = new Map(
    (images ?? []).map((i) => [
      i.id as number,
      {
        url: urls.get(i.storage_path),
        description: i.description,
        captions: (captions ?? []).filter((c) => c.image_id === i.id),
      },
    ])
  );
  const stepNames = new Map((steps ?? []).map((s) => [s.step_order as number, s.name as string]));

  return (
    <div className="space-y-8">
      <Link href="/" className="text-sm text-blue-600 hover:underline dark:text-blue-400">
        ← All chains
      </Link>

      <ChainForm chainId={chain.id} name={chain.name} description={chain.description ?? ""} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Steps</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Use <code className="rounded bg-gray-100 px-1 dark:bg-gray-800">{"{input}"}</code> for the
          previous step&apos;s output and{" "}
          <code className="rounded bg-gray-100 px-1 dark:bg-gray-800">{"{hint}"}</code> for the
          uploader&apos;s context. Tick &quot;Send image&quot; to attach the photo to a step.
        </p>
        <ol className="space-y-3">
          {(steps ?? []).map((step, i) => (
            <StepEditor
              key={step.id}
              chainId={chain.id}
              step={step as StepRow}
              isFirst={i === 0}
              isLast={i === (steps ?? []).length - 1}
            />
          ))}
        </ol>
        {!steps?.length && <p className="text-sm text-gray-500">No steps yet. Add the first one below.</p>}
        <AddStepForm chainId={chain.id} />
      </section>

      <GenerateForm chainId={chain.id} disabled={!steps?.length} stepCount={steps?.length ?? 0} />

      <RunHistory runs={runs} responses={(responses ?? []) as ResponseRow[]} media={media} stepNames={stepNames} />
    </div>
  );
}
