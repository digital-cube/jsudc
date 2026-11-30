// The lucide icons the package bundles by name: the same names as `@jsudc/react`'s
// `LUCIDE_ICONS` (test/icons.test.ts holds the two lists equal), from lucide-react-native. A host
// draws any other icon by registering it (`UdcProvider icons`). Keep the imports and keys sorted.
import {
  ActivityIcon,
  BookOpenIcon,
  Building2Icon,
  CalendarDaysIcon,
  ChartLineIcon,
  CircleIcon,
  Columns3Icon,
  DatabaseIcon,
  FileTextIcon,
  FolderGit2Icon,
  FolderOpenIcon,
  GlobeIcon,
  HouseIcon,
  InfoIcon,
  KanbanIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  ListTreeIcon,
  MapIcon,
  MapPinIcon,
  MessagesSquareIcon,
  NetworkIcon,
  PlaneIcon,
  TableIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react-native";
import type { NativeIcon } from "../kit/types.js";

/** @experimental may change until `@jsudc/react-native` ships. */
export const LUCIDE_ICONS: Readonly<Record<string, NativeIcon>> = {
  activity: ActivityIcon,
  "book-open": BookOpenIcon,
  "building-2": Building2Icon,
  "calendar-days": CalendarDaysIcon,
  "chart-line": ChartLineIcon,
  circle: CircleIcon,
  "columns-3": Columns3Icon,
  database: DatabaseIcon,
  "file-text": FileTextIcon,
  "folder-git-2": FolderGit2Icon,
  "folder-open": FolderOpenIcon,
  globe: GlobeIcon,
  house: HouseIcon,
  info: InfoIcon,
  kanban: KanbanIcon,
  layers: LayersIcon,
  "layout-dashboard": LayoutDashboardIcon,
  "layout-grid": LayoutGridIcon,
  "list-tree": ListTreeIcon,
  map: MapIcon,
  "map-pin": MapPinIcon,
  "messages-square": MessagesSquareIcon,
  network: NetworkIcon,
  plane: PlaneIcon,
  table: TableIcon,
};

/** The legacy bare names' icons, by the lucide name `iconNameOf` gives them. */
export const LEGACY_ICONS: Readonly<Record<string, NativeIcon>> = {
  "building-2": Building2Icon,
  users: UsersIcon,
  user: UserIcon,
};

/** What an unknown name draws: a row never breaks over its icon. */
export const FALLBACK_ICON: NativeIcon = CircleIcon;
