"use client";

import { Input } from "@/components/ui/input";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useIsMounted } from "@/lib/use-is-mounted";
import { Loader } from "@/components/ui/loader";
import { useSessionReady } from "@/lib/auth-client";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import Link from "next/link";
import { toast } from "sonner";
import Loading from "../loading";
import { AlreadyLoggedIn } from "@/components/AlreadyLoggedIn";
import { DemoLoginButton } from "./DemoLoginButton";
import { DemoFormNotice } from "@/components/DemoFormNotice";

//handleSubmit validates the form using this schema
const loginSchema = z.object({
  email: z.email("Invalid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// Infers types based on schema so no external type declaration necessary
type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginForm = ({
  redirectTo = "/",
  demoMode,
}: {
  redirectTo?: string;
  demoMode: boolean;
}) => {
  const router = useRouter();
  const { data: session, isPending } = useSessionReady();
  const isMounted = useIsMounted();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize form (React Hook Form provides handleSubmit here)
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginFormValues) {
    await signIn.email(
      {
        email: values.email,
        password: values.password,
      },
      {
        onRequest: () => {
          setIsLoading(true);
          setError(null);
        },
        onSuccess: () => {
          setIsLoading(false);
          toast.success("Signed in successfully");
          router.push(redirectTo);
        },
        onError: (ctx) => {
          setIsLoading(false);
          const message = ctx?.error?.message || "Failed to sign in";
          const code = String(ctx?.error?.code ?? "").toUpperCase();
          const needsVerification =
            code === "EMAIL_NOT_VERIFIED" ||
            message.toLowerCase().includes("verif");

          if (needsVerification) {
            toast.info(
              "Please verify your email. You can resend the link on the next page.",
            );
            router.push(
              `/email-verification?email=${encodeURIComponent(values.email)}`,
            );
            return;
          }

          setError(message);
        },
      },
    );
  }

  if (!isMounted || isPending) return <Loading />;

  if (session?.user) return <AlreadyLoggedIn />;

  return (
    <div className="font-sans flex flex-col items-center  justify-center gap-16">
      <main className="flex flex-col p-4 gap-[32px] row-start-2 justify-center items-center sm:items-start w-full max-w-md py-6 ">
        <Card className="w-full">
          <CardHeader className="w-full">
            <CardTitle className="text-2xl">Sign In</CardTitle>
            <CardDescription className="mb-4">
              Enter your email and password to access your account
            </CardDescription>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="w-full max-w-sm space-y-6"
              >
                {/* Error message */}
                {error && (
                  <div className="p-3 text-sm text-red-500 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-md">
                    {error}
                  </div>
                )}

                {/* Email field */}
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="you@example.com"
                          disabled={isLoading}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Password field */}
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="••••••••"
                          disabled={isLoading}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {demoMode && (
                  <DemoFormNotice>
                    Password sign-in is turned off in this demo. Use Try the demo
                    below.
                  </DemoFormNotice>
                )}

                {/* Submit button */}
                <Button
                  type="submit"
                  className="w-full hover:cursor-pointer"
                  disabled={isLoading || demoMode}
                >
                  {isLoading ? <Loader /> : "Sign In"}
                </Button>
              </form>
            </Form>
            {demoMode && <DemoLoginButton />}
            <div className="flex justify-center items-center">
              <span className="text-sm text-muted-foreground">
                Don&apos;t have an account?
              </span>
              <Link href="/signup">
                <Button
                  className="hover:cursor-pointer"
                  variant="link"
                  size="sm"
                >
                  Register
                </Button>
              </Link>
            </div>
          </CardHeader>
        </Card>
      </main>
    </div>
  );
};
