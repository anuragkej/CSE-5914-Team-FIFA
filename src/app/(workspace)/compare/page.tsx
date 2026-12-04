import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";
import { ReportLibrary } from "@/app/product/ReportLibrary";
export default function Page() {
  return (
    <WorkspaceFrame active="compare">
      <h1 className="font-heading text-4xl">Compare your leases</h1>
      <ReportLibrary compare={true} />
    </WorkspaceFrame>
  );
}
