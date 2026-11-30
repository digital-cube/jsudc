import "./index.css";
import "./brand.css";
import { applyBrand, loadBrand } from "./shell/brand";

// Before the first paint, so a stored brand never flashes the default one.
applyBrand(loadBrand());
