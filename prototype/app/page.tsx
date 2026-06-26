import { Suspense } from "react";
import EditorView from "./EditorView";

// useSearchParams требует границы Suspense.
export default function Home() {
  return (
    <Suspense fallback={null}>
      <EditorView />
    </Suspense>
  );
}
