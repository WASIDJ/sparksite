"use client";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { MessageContainer } from "../components/message-container";
import { Suspense, useState } from "react";
import { Fragment } from "@/generated/prisma/client";
import { ProjectHeader } from "../components/project-header";

interface Props {
  projectId: string;
}
export const ProjectView = ({ projectId }: Props) => {
  const [activeFragment, setActiveFragment] = useState<Fragment | null>(null);
  return (
    <div className="h-screen" suppressHydrationWarning>
      <ResizablePanelGroup
        orientation="horizontal"
        className="h-full"
        suppressHydrationWarning
      >
        <ResizablePanel
          defaultSize={35}
          minSize={30}
          className="flex flex-col min-h-0"
        >
          <ProjectHeader projectId={projectId} />
          <Suspense fallback={<div>Loading...</div>}>
            <MessageContainer
              projectId={projectId}
              activeFragment={activeFragment}
              setActiveFragment={setActiveFragment}
            />
          </Suspense>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel
          defaultSize={65}
          minSize={50}
          className="flex flex-col min-h-0"
        >
          <div
            className="flex flex-col min-h-0 h-full"
            suppressHydrationWarning
          >
            TODO: webpreview
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
};
