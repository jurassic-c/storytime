import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DefinitionRemoveBlockedDialogProps = {
  open: boolean;
  label: string;
  machineName: string;
  onOpenChange: (open: boolean) => void;
};

export function DefinitionRemoveBlockedDialog({
  open,
  label,
  machineName,
  onOpenChange,
}: DefinitionRemoveBlockedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent role="alertdialog" aria-describedby="definition-remove-blocked-desc">
        <DialogHeader>
          <DialogTitle id="definition-remove-blocked-title">Can&apos;t remove &ldquo;{label}&rdquo;</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <DialogDescription id="definition-remove-blocked-desc" className="text-muted-foreground">
            Story content still references <code className="font-mono text-xs">{machineName}</code>.
            Update or remove those references first, then try again.
          </DialogDescription>
          <p className="text-sm text-muted-foreground">
            Check the Validation panel for affected gates or effects.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}