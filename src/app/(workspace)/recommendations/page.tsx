import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";
import { ListingsPanel } from "@/app/product/ListingsPanel";
export default function Page() {
  return (
    <WorkspaceFrame active="listings">
      <h1 className="font-heading text-4xl">
        Listings that match your preferences
      </h1>
      <ListingsPanel recommended />
    </WorkspaceFrame>
  );
}
