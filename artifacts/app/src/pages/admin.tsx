import { useState } from "react";
import { useListVideos, useUploadVideo, useDeleteVideo, getListVideosQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Shield, Trash2, Upload, PlayCircle, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

const uploadSchema = z.object({
  code: z.string().min(1, "Access code is required").max(50),
  caption: z.string().min(1, "Caption is required"),
  videoUrl: z.string().url("Must be a valid URL"),
  telegramUserId: z.string().min(1, "Telegram User ID is required"),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

export default function Admin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: videos, isLoading: isLoadingVideos } = useListVideos({
    query: {
      queryKey: getListVideosQueryKey(),
      retry: false
    }
  });

  const uploadMutation = useUploadVideo();
  const deleteMutation = useDeleteVideo();

  const form = useForm<UploadFormValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      code: "",
      caption: "",
      videoUrl: "",
      telegramUserId: "",
    },
  });

  const onSubmit = (values: UploadFormValues) => {
    uploadMutation.mutate({ data: values }, {
      onSuccess: () => {
        toast({
          title: "Upload Successful",
          description: "The video has been securely vaulted.",
        });
        form.reset();
        queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
      },
      onError: (error) => {
        toast({
          variant: "destructive",
          title: "Upload Failed",
          description: error.error || "Could not upload video. Verify your Telegram ID.",
        });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to permanently delete this video?")) {
      deleteMutation.mutate({ id }, {
        onSuccess: () => {
          toast({
            title: "Video Deleted",
            description: "The video has been removed from the vault.",
          });
          queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
        },
        onError: (error) => {
          toast({
            variant: "destructive",
            title: "Delete Failed",
            description: error.error || "Could not delete video.",
          });
        }
      });
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-background p-6 md:p-12 relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-5xl mx-auto space-y-8 relative z-10">
        
        <header className="flex items-center gap-3 pb-6 border-b border-white/10">
          <Shield className="w-8 h-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold text-foreground tracking-tight">Admin Vault</h1>
            <p className="text-muted-foreground text-sm">Secure video distribution center</p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-1">
            <Card className="bg-card/40 backdrop-blur border-white/10 shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Upload className="w-4 h-4" />
                  New Upload
                </CardTitle>
                <CardDescription>Encrypt a new video into the vault</CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="code"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Access Code</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. ALPHA-99" className="bg-secondary/50 border-white/5" {...field} data-testid="input-admin-code" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="videoUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Video URL</FormLabel>
                          <FormControl>
                            <Input placeholder="https://..." className="bg-secondary/50 border-white/5" {...field} data-testid="input-admin-url" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="caption"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Caption</FormLabel>
                          <FormControl>
                            <Textarea placeholder="Context or transcript..." className="bg-secondary/50 border-white/5 resize-none h-24" {...field} data-testid="input-admin-caption" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="telegramUserId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Admin Telegram ID</FormLabel>
                          <FormControl>
                            <Input placeholder="Verification ID" type="password" className="bg-secondary/50 border-white/5" {...field} data-testid="input-admin-telegram" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" disabled={uploadMutation.isPending} className="w-full mt-4" data-testid="button-upload">
                      {uploadMutation.isPending ? "Encrypting..." : "Vault Video"}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          <div className="md:col-span-2">
            <Card className="bg-card/40 backdrop-blur border-white/10 shadow-xl h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <PlayCircle className="w-4 h-4" />
                  Vaulted Content
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoadingVideos ? (
                  <div className="flex justify-center py-12 text-muted-foreground">
                    Loading records...
                  </div>
                ) : !videos || videos.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground border border-dashed border-white/10 rounded-lg bg-secondary/20">
                    No videos in the vault yet.
                  </div>
                ) : (
                  <div className="rounded-md border border-white/10 overflow-hidden">
                    <Table>
                      <TableHeader className="bg-secondary/50 hover:bg-secondary/50">
                        <TableRow className="border-white/10">
                          <TableHead className="text-muted-foreground">Code</TableHead>
                          <TableHead className="text-muted-foreground">Caption Snippet</TableHead>
                          <TableHead className="text-muted-foreground">Date</TableHead>
                          <TableHead className="text-right text-muted-foreground">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {videos.map((video) => (
                          <TableRow key={video.id} className="border-white/10 border-b last:border-0 hover:bg-white/[0.02]">
                            <TableCell className="font-mono text-xs text-primary font-medium" data-testid={`text-code-${video.id}`}>
                              {video.code}
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate text-sm text-foreground/80" title={video.caption}>
                              {video.caption}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {format(new Date(video.createdAt), "MMM d, yyyy")}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={() => handleDelete(video.id)}
                                disabled={deleteMutation.isPending}
                                className="h-8 w-8 text-destructive/70 hover:text-destructive hover:bg-destructive/10"
                                data-testid={`button-delete-${video.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

      </div>
    </div>
  );
}
