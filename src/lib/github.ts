import "server-only";

/** Starts the agent workflow in GitHub Actions. Returns an error message, or null on success. */
export async function dispatchAgent(inputs: { run_id: string; approval_id?: string }): Promise<string | null> {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  const workflow = process.env.GITHUB_WORKFLOW ?? "agent.yml";
  if (!token || !repo) return "The agent runner is not connected yet.";
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ ref: process.env.GITHUB_REF ?? "main", inputs: { run_id: inputs.run_id, approval_id: inputs.approval_id ?? "" } }),
    cache: "no-store",
  });
  if (res.status === 204) return null;
  console.error("[github] dispatch failed", res.status, (await res.text()).slice(0, 300));
  return "Could not start the agent. Try again in a minute.";
}
