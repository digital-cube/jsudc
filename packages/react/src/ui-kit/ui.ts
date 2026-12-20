// @jsudc/react/ui: the default UI kit and the primitives it is built from
// (Radix + Tailwind). `defaultUiKit` is what the renderers draw with when no
// other kit is provided; the primitives are here for a host that wants the
// same Button or Dialog on its own pages.

export { Button, type ButtonProps } from "../components/ui/button.js";
export { Calendar } from "../components/ui/calendar.js";
export { Checkbox } from "../components/ui/checkbox.js";
export {
  Command,
  type CommandCheckPosition,
  CommandEmpty,
  type CommandFilter,
  type CommandFilterItem,
  CommandGroup,
  type CommandGroupProps,
  type CommandHomeEnd,
  CommandInput,
  type CommandInputProps,
  CommandItem,
  type CommandItemProps,
  CommandList,
  type CommandMultipleProps,
  type CommandProps,
  CommandSeparator,
  type CommandSingleProps,
  CommandStatus,
  type CommandStatusProps,
  commandFilter,
} from "../components/ui/command.js";
export { DatePicker, DateRangePicker } from "../components/ui/date-picker.js";
export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  type DialogFooterProps,
  type DialogFooterStack,
  DialogTrigger,
} from "../components/ui/dialog.js";
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.js";
export {
  FileDropzone,
  type FileDropzoneProps,
  type FileDropzoneRenderState,
  type FileDropzoneState,
  type FileRejection,
  type FileRejectReason,
  fileMatchesAccept,
} from "../components/ui/file-dropzone.js";
export {
  HoverCard,
  HoverCardContent,
  type HoverCardContentProps,
  type HoverCardProps,
  HoverCardTrigger,
  type HoverCardTriggerProps,
} from "../components/ui/hover-card.js";
export { Input, inputClass, NativeSelect } from "../components/ui/input.js";
export { Label, type LabelProps } from "../components/ui/label.js";
export { Kbd, Skeleton, Spinner } from "../components/ui/misc.js";
export {
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  usePopoverClose,
} from "../components/ui/popover.js";
export { Progress, type ProgressProps, type ProgressState } from "../components/ui/progress.js";
export { Segmented, type SegmentedOption } from "../components/ui/segmented.js";
export { Select, type SelectOption } from "../components/ui/select.js";
export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  type SheetContentProps,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  type SheetSide,
  SheetTitle,
  SheetTrigger,
} from "../components/ui/sheet.js";
export {
  Stepper,
  type StepperOrientation,
  type StepperProps,
  type StepperStep,
  type StepperStepState,
} from "../components/ui/stepper.js";
export { Toaster, type ToastInput, type ToastVariant, useToast } from "../components/ui/toast.js";
export { Tip, TooltipProvider } from "../components/ui/tooltip.js";
export { UDC_SCOPE_CLASS } from "../lib/scope.js";
export { defaultUiKit } from "./default.js";
