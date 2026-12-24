import type { ReactNode } from "react";

type ContainerGroupProps = {
  title: string;
  children: ReactNode;
};

export function ContainerGroup({ title, children }: ContainerGroupProps) {
  return (
    <div className="space-y-3 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}