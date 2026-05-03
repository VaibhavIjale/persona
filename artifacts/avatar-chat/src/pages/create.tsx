import { useState, useRef, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Upload, User, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateAvatar,
  useCreateOpenaiConversation,
  getListAvatarsQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  bio: z.string().min(10, "Bio must be at least 10 characters"),
  personality: z.string().min(10, "Personality description must be at least 10 characters"),
  interests: z.string().min(5, "Interests must be at least 5 characters"),
});

type FormData = z.infer<typeof schema>;

export default function CreateAvatar() {
  const [, setLocation] = useLocation();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const createAvatar = useCreateAvatar();
  const createConversation = useCreateOpenaiConversation();

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", bio: "", personality: "", interests: "" },
  });

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setPreviewUrl(result);
      setImageBase64(result);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const onSubmit = async (data: FormData) => {
    const avatar = await createAvatar.mutateAsync({
      data: { ...data, imageBase64: imageBase64 ?? null },
    });

    await queryClient.invalidateQueries({ queryKey: getListAvatarsQueryKey() });

    const conversation = await createConversation.mutateAsync({
      data: { title: `Chat with ${avatar.name}`, avatarId: avatar.id },
    });

    setLocation(`/avatar/${avatar.id}?conv=${conversation.id}`);
  };

  const isSubmitting = createAvatar.isPending || createConversation.isPending;

  return (
    <div className="min-h-screen px-6 py-12 max-w-3xl mx-auto">
      <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4 }}>
        <Link href="/">
          <button className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-10 text-sm">
            <ArrowLeft className="w-4 h-4" />
            Back to Avatars
          </button>
        </Link>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }}>
        <h1 className="text-4xl font-display font-bold text-foreground mb-2">Create Avatar</h1>
        <p className="text-muted-foreground mb-10">
          Upload a photo and describe the person. The more vivid, the more alive they will feel.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div
            className={`relative flex flex-col items-center justify-center h-64 md:h-full min-h-48 rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden ${
              isDragging
                ? "border-primary bg-primary/10 shadow-[0_0_30px_rgba(0,229,255,0.2)]"
                : "border-white/15 hover:border-primary/50 hover:bg-card"
            }`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            data-testid="upload-zone"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              data-testid="input-file-upload"
            />

            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Preview" className="absolute inset-0 w-full h-full object-cover" />
                <button
                  onClick={(e) => { e.stopPropagation(); setPreviewUrl(null); setImageBase64(null); }}
                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-black/60 backdrop-blur flex items-center justify-center hover:bg-black/80 transition-colors z-10"
                  data-testid="button-remove-image"
                >
                  <X className="w-3.5 h-3.5 text-white" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 text-muted-foreground p-6 text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
                  {isDragging ? <Upload className="w-6 h-6 text-primary animate-bounce" /> : <User className="w-6 h-6" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Drop a photo here</p>
                  <p className="text-xs mt-1">or click to browse</p>
                </div>
              </div>
            )}
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Marie Curie" data-testid="input-name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="bio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Biography</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Who is this person? What's their story, background, what defines them?"
                        className="resize-none h-24"
                        data-testid="input-bio"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="personality"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Personality</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="How do they speak? What are they like? Warm, witty, analytical, poetic?"
                        className="resize-none h-20"
                        data-testid="input-personality"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="interests"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Interests</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. quantum physics, music, philosophy of mind"
                        data-testid="input-interests"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button
                type="submit"
                className="w-full shadow-[0_0_20px_rgba(0,229,255,0.2)]"
                disabled={isSubmitting}
                data-testid="button-create"
              >
                {isSubmitting ? "Creating..." : "Create Avatar"}
              </Button>
            </form>
          </Form>
        </div>
      </motion.div>
    </div>
  );
}
