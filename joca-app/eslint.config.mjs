import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // eslint-plugin-react's version auto-detect calls context.getFilename, which ESLint 10 removed.
  { settings: { react: { version: "19.2" } } },
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@prisma/client",
              message: 'Import the Prisma client from "@/lib/prisma".',
            },
          ],
          patterns: [
            {
              group: ["@supabase/*"],
              message:
                "Login and data go through Better Auth and Prisma. Supabase is only ever hosted Postgres.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ["src/lib/demo.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name='DEMO_MODE']",
          message: 'Use isDemoMode() from "@/lib/demo".',
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
