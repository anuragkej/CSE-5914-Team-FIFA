import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";
import { PreferencesForm } from "@/app/product/PreferencesForm";
export default function Page() {
  return (
    <WorkspaceFrame active="listings">
      <h1 className="font-heading text-4xl">Housing preferences</h1>
      <PreferencesForm />
    </WorkspaceFrame>
  );
}
