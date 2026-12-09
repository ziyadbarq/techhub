"use client";

import { useEffect, useRef, useState } from "react";
import { useClientSetting } from "@/hooks/use-client-settings";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { loginSchema, type LoginInput } from "@/lib/auth/validation";
import { safeReturnPath } from "@/lib/auth/safe-return-path";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

type LoginFormProps = {
  autoFocus?: boolean;
  isPrimary?: boolean;
};

export function LoginForm({
  autoFocus = true,
  isPrimary = true,
}: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const emailRegSetting = useClientSetting(
    "NEXT_PUBLIC_ENABLE_EMAIL_REGISTRATION",
  );
  const isEmailRegistrationEnabled = emailRegSetting !== "false";

  // Get the redirect path from query params, default to dashboard
  const redirectTo = safeReturnPath(searchParams.get("from"));

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  // Auto-focus email field when requested (e.g. when the form is expanded)
  useEffect(() => {
    if (autoFocus) {
      emailRef.current?.focus();
    }
  }, [autoFocus]);

  const onSubmit = async (data: LoginInput) => {
    try {
      setError(null);
      setIsLoading(true);

      const response = await authClient.signIn.email({
        email: data.email,
        password: data.password,
        callbackURL: redirectTo,
        rememberMe,
      });

      if (response.error) {
        setError(response.error.message || "Invalid email or password");
        return;
      }

      // Successful login - redirect to original page or dashboard
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="username"
                  disabled={isLoading}
                  {...field}
                  ref={emailRef}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput
                  placeholder="••••••••"
                  autoComplete="current-password"
                  disabled={isLoading}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Checkbox
              id="remember-me"
              checked={rememberMe}
              onCheckedChange={(checked) => setRememberMe(checked === true)}
              disabled={isLoading}
            />
            <label
              htmlFor="remember-me"
              className="text-muted-foreground cursor-pointer text-sm select-none"
            >
              Remember me
            </label>
          </div>

          <Link
            href="/forgot-password"
            className="text-brand-text hover:text-brand-text/80 text-sm font-medium underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {isEmailRegistrationEnabled && (
          <div className="flex items-center justify-center">
            <Link
              href="/register"
              className="text-brand-text hover:text-brand-text/80 text-sm font-medium underline-offset-4 hover:underline"
            >
              Need an account?
            </Link>
          </div>
        )}

        <Button
          type="submit"
          className={
            isPrimary
              ? "bg-barq-yellow text-barq-black hover:bg-barq-yellow/90 w-full"
              : "w-full"
          }
          size="lg"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Signing in...
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>
    </Form>
  );
}
