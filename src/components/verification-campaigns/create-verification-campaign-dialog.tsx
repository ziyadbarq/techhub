/**
 * Create Verification Campaign Dialog
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { startOfToday } from "date-fns";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { useDateFormat } from "@/contexts/user-preferences-context";
import { toZonedDayStart } from "@/lib/utils/date-format";
import {
  CreateVerificationCampaignSchema,
  type CreateVerificationCampaignDTO,
} from "@/interface-adapters/dtos/generated/verification-campaign.dto";
import { createVerificationCampaign } from "@/interface-adapters/controllers/verification-campaign.controller";

interface CreateVerificationCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CreateVerificationCampaignDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateVerificationCampaignDialogProps) {
  const { timezone, formatDateInputValue } = useDateFormat();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<CreateVerificationCampaignDTO>({
    resolver: zodResolver(
      CreateVerificationCampaignSchema,
    ) as Resolver<CreateVerificationCampaignDTO>,
    defaultValues: {
      name: "",
      description: "",
      targetType: "CI",
      scheduledStart: new Date(),
      scheduledEnd: null,
    },
  });

  const handleSubmit = async (data: CreateVerificationCampaignDTO) => {
    setIsSubmitting(true);
    try {
      const result = await createVerificationCampaign(data);

      if (result.success) {
        toast.success("Campaign created successfully");
        form.reset();
        onOpenChange(false);
        onSuccess();
      } else {
        toast.error(result.error);
      }
    } catch (_error) {
      toast.error("Failed to create campaign");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Verification Campaign</DialogTitle>
          <DialogDescription>
            Create a new verification campaign to audit configuration items or
            assets.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Campaign Name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g., Q1 2025 Asset Verification"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe the purpose and scope of this verification campaign..."
                      rows={3}
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormDescription>
                    Optional description of the campaign goals and requirements
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="targetType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Target Type</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select target type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="CI">Configuration Items</SelectItem>
                      <SelectItem value="ASSET">Assets</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Type of objects to verify in this campaign
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="scheduledStart"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Scheduled Start Date</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={formatDateInputValue(field.value) || undefined}
                      onChange={(ymd) =>
                        field.onChange(
                          toZonedDayStart(ymd, timezone) ?? undefined,
                        )
                      }
                      disabled={(date) => date < startOfToday()}
                      clearable={false}
                    />
                  </FormControl>
                  <FormDescription>
                    When the campaign should become active
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="scheduledEnd"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Scheduled End Date (Optional)</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={formatDateInputValue(field.value) || undefined}
                      onChange={(ymd) =>
                        field.onChange(
                          toZonedDayStart(ymd, timezone) ?? undefined,
                        )
                      }
                      placeholder="Pick a date (optional)"
                      disabled={(date) =>
                        date < (form.watch("scheduledStart") || startOfToday())
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    Optional deadline for campaign completion
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-barq-yellow text-barq-black hover:bg-barq-yellow/90"
              >
                {isSubmitting ? "Creating..." : "Create Campaign"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
