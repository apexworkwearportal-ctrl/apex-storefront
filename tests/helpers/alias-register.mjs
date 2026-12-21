// node --import ./tests/helpers/alias-register.mjs …   (test only: "@/..." imports, see alias-hooks.mjs)
import { register } from "node:module";
register(new URL("./alias-hooks.mjs", import.meta.url));
