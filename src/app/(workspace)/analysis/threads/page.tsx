import { ThreadsPageBody } from "@/app/journey/AnalysisViews";
import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";

export default function ThreadsPage() {
  return (
    <WorkspaceFrame active="new">
      <ThreadsPageBody />
    </WorkspaceFrame>
  );
}
