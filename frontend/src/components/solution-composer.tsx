"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { compressImage } from "@/lib/image-utils";
import { createClient } from "@/lib/supabase/client";
import type { Product, Profile } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface SolutionComposerProps {
  profile: Profile;
  products: Pick<Product, "id" | "name">[];
  defaultProductId?: string;
  lockProduct?: boolean;
  heading?: string;
  subheading?: string;
  onSolutionCreated?: (solutionId: string) => void;
}

export function SolutionComposer({
  profile,
  products,
  defaultProductId,
  lockProduct = false,
  heading = "Upload Design Solution",
  subheading = "Share a visual redesign addressing a reported product flaw.",
  onSolutionCreated,
}: SolutionComposerProps) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [productId, setProductId] = useState(
    defaultProductId || products[0]?.id || ""
  );
  const [title, setTitle] = useState("");
  const [improvements, setImprovements] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (defaultProductId) {
      setProductId(defaultProductId);
    } else if (!productId && products.length > 0) {
      setProductId(products[0].id);
    }
  }, [defaultProductId, productId, products]);

  function acceptFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return;
    }
    setError(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) acceptFile(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  }

  function clearPhoto() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedTitle = title.trim();
    const trimmedImprovements = improvements.trim();

    if (!productId) {
      setError("Select a target product.");
      return;
    }
    if (!trimmedTitle) {
      setError("Enter a solution title.");
      return;
    }
    if (!trimmedImprovements) {
      setError("Describe what was improved.");
      return;
    }

    setSubmitting(true);

    try {
      let imageUrl: string | null = null;

      if (photoFile) {
        const compressed = await compressImage(photoFile, {
          maxWidth: 1400,
          quality: 0.82,
        });
        const safeBase =
          photoFile.name
            .replace(/\.[^.]+$/, "")
            .toLowerCase()
            .replace(/[^a-z0-9-_]/g, "-")
            .slice(0, 32) || "prototype";
        const filePath = `${profile.id}/solutions/${Date.now()}-${safeBase}.${compressed.ext}`;

        const { error: uploadError } = await supabase.storage
          .from("review-photos")
          .upload(filePath, compressed.blob, {
            cacheControl: "3600",
            contentType: compressed.contentType,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Image upload failed: ${uploadError.message}`);
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from("review-photos").getPublicUrl(filePath);

        imageUrl = publicUrl;
      }

      const { data: inserted, error: insertError } = await supabase
        .from("design_solutions")
        .insert({
          product_id: productId,
          designer_id: profile.id,
          title: trimmedTitle,
          improvements: trimmedImprovements,
          image_url: imageUrl,
        })
        .select("id")
        .single();

      if (insertError || !inserted) {
        throw new Error(
          insertError?.message || "Failed to publish design solution."
        );
      }

      setTitle("");
      setImprovements("");
      clearPhoto();
      setSuccess("Design solution published.");
      onSolutionCreated?.(inserted.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not publish solution."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
      <div className="mb-4 border-b border-[#DCD8D0] pb-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-[#141413]">
          {heading}
        </h2>
        <p className="mt-0.5 text-xs text-[#7C7870]">{subheading}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label
            htmlFor="solution-product"
            className="text-[11px] uppercase tracking-wider text-[#7C7870]"
          >
            Target Problem / Product
          </Label>
          <select
            id="solution-product"
            value={productId}
            disabled={submitting || lockProduct || products.length === 0}
            onChange={(e) => setProductId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-[#DCD8D0] bg-[#F5F3EE] px-3 text-sm text-[#141413] transition-colors duration-150 focus-visible:border-[#141413] focus-visible:bg-[#FDFCFA] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
          >
            {products.length === 0 ? (
              <option value="">No products available</option>
            ) : (
              products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="solution-title"
            className="text-[11px] uppercase tracking-wider text-[#7C7870]"
          >
            Solution Title
          </Label>
          <Input
            id="solution-title"
            placeholder="e.g. Ergonomic Ribbed Silicone Sleeve & Leak-Lock Cap"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
            className="h-9"
          />
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="solution-improvements"
            className="text-[11px] uppercase tracking-wider text-[#7C7870]"
          >
            What Was Improved
          </Label>
          <Textarea
            id="solution-improvements"
            rows={3}
            placeholder="Describe the ergonomic, material, or structural fix..."
            value={improvements}
            onChange={(e) => setImprovements(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase tracking-wider text-[#7C7870]">
            Design Prototype / Sketch Upload
          </Label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            id={lockProduct ? "studio-solution-photo" : "solution-photo-input"}
          />

          {photoPreview ? (
            <div className="relative overflow-hidden rounded-md border border-[#DCD8D0] bg-[#EAE6DF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreview}
                alt="Design prototype preview"
                className="aspect-[16/10] w-full object-cover"
              />
              <button
                type="button"
                onClick={clearPhoto}
                disabled={submitting}
                aria-label="Remove image"
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-sm border border-[#DCD8D0] bg-[#FDFCFA] text-[#141413] hover:bg-[#F5F3EE]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed px-4 py-5 text-center transition-colors duration-150",
                dragging
                  ? "border-[#2563EB] bg-[#EFF6FF]"
                  : "border-[#DCD8D0] bg-[#F5F3EE] hover:border-[#2563EB]"
              )}
            >
              <ImagePlus className="h-4 w-4 text-[#7C7870]" />
              <p className="text-xs font-medium text-[#141413]">
                Drop prototype sketch or click to upload
              </p>
              <p className="text-[11px] text-[#7C7870]">PNG, JPG up to 5 MB</p>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs text-[#BE123C]">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 text-xs text-[#0D9488]">
            {success}
          </div>
        )}

        <Button
          type="submit"
          disabled={submitting || products.length === 0}
          className="h-10 w-full bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? "Publishing..." : "Publish Design Solution"}
        </Button>
      </form>
    </div>
  );
}
