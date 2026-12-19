"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { compressImage } from "@/lib/image-utils";
import { createClient } from "@/lib/supabase/client";
import { QUICK_TAGS, type Product, type Profile, type QuickTag } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface PostComposerProps {
  profile: Profile;
  products: Product[];
  onProductCreated?: (product: Product) => void;
  onPostCreated?: (postId: string) => void;
}

export function PostComposer({
  profile,
  products,
  onProductCreated,
  onPostCreated,
}: PostComposerProps) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [productName, setProductName] = useState("");
  const [selectedTag, setSelectedTag] = useState<QuickTag | null>("Grip");
  const [issueText, setIssueText] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function resolveProductId(name: string): Promise<string> {
    const trimmed = name.trim();
    const existing = products.find(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing.id;

    const { data: matched } = await supabase
      .from("products")
      .select("id, name, category, created_at")
      .ilike("name", trimmed)
      .limit(1);

    if (matched && matched.length > 0) {
      onProductCreated?.(matched[0] as Product);
      return matched[0].id;
    }

    const { data: created, error: createError } = await supabase
      .from("products")
      .insert({ name: trimmed, category: "General" })
      .select("id, name, category, created_at")
      .single();

    if (createError || !created) {
      throw new Error(createError?.message || "Failed to create product.");
    }

    onProductCreated?.(created as Product);
    return created.id;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedProduct = productName.trim();
    const trimmedIssue = issueText.trim();

    if (!trimmedProduct) {
      setError("Enter a product name.");
      return;
    }
    if (!selectedTag) {
      setError("Select one quick tag.");
      return;
    }
    if (!trimmedIssue) {
      setError("Describe the issue briefly.");
      return;
    }

    setSubmitting(true);

    try {
      let photoUrl: string | null = null;

      if (photoFile) {
        const compressed = await compressImage(photoFile, {
          maxWidth: 1400,
          quality: 0.82,
        });
        const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${compressed.ext}`;
        const filePath = `${profile.id}/${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("review-photos")
          .upload(filePath, compressed.blob, {
            cacheControl: "3600",
            contentType: compressed.contentType,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Photo upload failed: ${uploadError.message}`);
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from("review-photos").getPublicUrl(filePath);

        photoUrl = publicUrl;
      }

      const productId = await resolveProductId(trimmedProduct);

      const { data: inserted, error: insertError } = await supabase
        .from("review_posts")
        .insert({
          user_id: profile.id,
          product_id: productId,
          photo_url: photoUrl,
          issue_text: trimmedIssue,
          quick_tag: selectedTag,
        })
        .select("id")
        .single();

      if (insertError || !inserted) {
        throw new Error(insertError?.message || "Failed to publish review.");
      }

      setProductName("");
      setIssueText("");
      setSelectedTag("Grip");
      clearPhoto();
      onPostCreated?.(inserted.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish review.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#DCD8D0] bg-[#FDFCFA] p-5">
      <div className="mb-4 border-b border-[#DCD8D0] pb-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-[#141413]">
          Post Product Review
        </h2>
        <p className="mt-0.5 text-xs text-[#7C7870]">
          Document a physical flaw with a photo and tag.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="product-name" className="text-[11px] uppercase tracking-wider text-[#7C7870]">
            Product Name
          </Label>
          <Input
            id="product-name"
            list="designpulse-products"
            placeholder="e.g. HydroFlow Bottle 750ml"
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            disabled={submitting}
            className="h-9"
          />
          <datalist id="designpulse-products">
            {products.map((product) => (
              <option key={product.id} value={product.name} />
            ))}
          </datalist>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase tracking-wider text-[#7C7870]">
            Category Tag
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TAGS.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  disabled={submitting}
                  onClick={() => setSelectedTag(tag)}
                  className={cn(
                    "rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                    active
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                      : "border-[#DCD8D0] bg-[#F5F3EE] text-[#4A4843] hover:border-[#141413] hover:text-[#141413]"
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="issue-text" className="text-[11px] uppercase tracking-wider text-[#7C7870]">
            Issue Note
          </Label>
          <Textarea
            id="issue-text"
            rows={2}
            maxLength={280}
            placeholder="1–2 lines describing what broke, slipped, or felt wrong..."
            value={issueText}
            onChange={(e) => setIssueText(e.target.value)}
            disabled={submitting}
          />
          <div className="flex justify-end">
            <span className="text-[11px] tabular-nums text-[#7C7870]">
              {issueText.length}/280
            </span>
          </div>
        </div>

        {/* Drag-and-drop photo box */}
        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase tracking-wider text-[#7C7870]">
            Evidence Photo
          </Label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            id="review-photo-input"
          />

          {photoPreview ? (
            <div className="relative overflow-hidden rounded-md border border-[#DCD8D0] bg-[#EAE6DF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreview}
                alt="Selected product preview"
                className="aspect-[16/10] w-full object-cover"
              />
              <button
                type="button"
                onClick={clearPhoto}
                disabled={submitting}
                aria-label="Remove photo"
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
                  : "border-[#DCD8D0] bg-[#F5F3EE] hover:border-[#141413]"
              )}
            >
              <ImagePlus className="h-4 w-4 text-[#7C7870]" />
              <p className="text-xs font-medium text-[#141413]">
                Drop a photo or click to upload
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

        <Button
          type="submit"
          disabled={submitting}
          className="h-10 w-full bg-[#141413] text-[#FDFCFA] hover:bg-[#2B2A28]"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? "Publishing..." : "Publish Review"}
        </Button>
      </form>
    </div>
  );
}
