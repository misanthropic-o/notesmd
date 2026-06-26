import { Suspense } from "react";
import PagesView from "./PagesView";

export default function AllPages() {
  return (
    <Suspense fallback={null}>
      <PagesView />
    </Suspense>
  );
}
