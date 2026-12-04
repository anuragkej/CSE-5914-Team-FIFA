import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";
import { ReportLibrary } from "@/app/product/ReportLibrary";
export default function Page() {
  return (
    <WorkspaceFrame active="saved">
      <h1 className="font-heading text-4xl">Saved analyses</h1>
      <ReportLibrary compare={false} />
    </WorkspaceFrame>
  );
}
