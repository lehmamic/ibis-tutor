// Icon.tsx – All icons of the app, in one place. They come from Lucide (lucide.dev): simple line icons
// that all look alike. No emojis as icons (rule of the design system, see docs/design-system.md).
//
//   <Icon of={Camera} />            an icon next to text (screen readers skip it)
//   <Icon of={Camera} label="…" />  an icon on its own: screen readers read the label
import type { LucideIcon } from "lucide-react";

export function Icon({ of: Of, size, label, className }: { of: LucideIcon; size?: number; label?: string; className?: string }) {
  return (
    <Of className={"icon" + (className ? " " + className : "")} size={size ?? 20} strokeWidth={2}
      aria-hidden={label ? undefined : true} aria-label={label} role={label ? "img" : undefined} />
  );
}

export {
  AlarmClock, Archive, ArchiveRestore, ArrowRight, ArrowRightLeft, Merge, Type, Award, BookOpen, CalendarDays, CalendarOff, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardCheck, Clock, Download, FileText, Flame, FolderOpen, Hand, ImageUp,
  KeyRound, RefreshCw, Settings, TrendingUp, Users, CircleCheck, Copy, ExternalLink, SquareTerminal, Wrench,
  Images, Inbox, Layers, CalendarClock, Library, Lightbulb, Lock, MessageCircleQuestion, Monitor, Moon, MoreHorizontal, NotebookPen, Paperclip, PartyPopper, Pencil,
  PencilLine, Plus, Printer, RotateCcw, Send, SkipForward, Smile, Sparkles, Star, Sun, Target, Timer, Trash2, TriangleAlert, Upload, WandSparkles, X,
} from "lucide-react";
