import { Button, IconButton } from "./buttons.js";
import { Skeleton, Spinner, Toaster } from "./feedback.js";
import { Checkbox, Chip, Segmented, Switch, TextField } from "./fields.js";
import { Dialog, Menu, Picker, Sheet } from "./overlays.js";
import { DatePicker, Slider } from "./pickers.js";
import type { NativeUiKit } from "./types.js";

/**
 * The package's own kit: `StyleSheet` over the theme, no UI library.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const defaultNativeUiKit: NativeUiKit = {
  Button,
  IconButton,
  TextField,
  Switch,
  Checkbox,
  Segmented: Segmented as NativeUiKit["Segmented"],
  Chip,
  Sheet,
  Menu,
  Dialog,
  Picker: Picker as NativeUiKit["Picker"],
  DatePicker,
  Slider,
  Spinner,
  Skeleton,
  Toaster,
};
