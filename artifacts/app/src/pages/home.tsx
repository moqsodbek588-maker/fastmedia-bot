import { useState } from "react";
import { useLookupVideo, getLookupVideoQueryKey, useHealthCheck } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Lock, Search, AlertCircle, Play, Server } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Home() {
  const [searchInput, setSearchInput] = useState("");
  const [activeCode, setActiveCode] = useState("");

  const { data: health } = useHealthCheck({ query: { retry: false } });

  const { data: video, error, isFetching } = useLookupVideo(
    { code: activeCode },
    { 
      query: { 
        enabled: !!activeCode, 
        queryKey: getLookupVideoQueryKey({ code: activeCode }),
        retry: false 
      } 
    }
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setActiveCode(searchInput.trim());
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center p-6 bg-background relative overflow-hidden">
      {/* Subtle glowing cinematic background accent */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
      
      <div className="absolute top-6 right-6 flex items-center gap-2 text-xs font-mono text-muted-foreground opacity-50">
        <Server className="w-3 h-3" />
        {health ? "VAULT_ONLINE" : "CONNECTING..."}
      </div>

      <div className="w-full max-w-2xl z-10 space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
        
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-secondary text-primary mb-4 border border-white/5">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-foreground">Secure Vault</h1>
          <p className="text-muted-foreground">Enter your access code to decrypt the video.</p>
        </div>

        <Card className="bg-card/50 backdrop-blur-xl border-white/10 shadow-2xl">
          <CardContent className="p-6">
            <form onSubmit={handleSearch} className="flex gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input 
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter secret code..."
                  className="pl-10 h-12 bg-secondary/50 border-white/10 text-lg placeholder:text-muted-foreground/50 focus-visible:ring-1 focus-visible:ring-primary/50 transition-all"
                  data-testid="input-code"
                />
              </div>
              <Button type="submit" disabled={isFetching || !searchInput.trim()} className="h-12 px-8 text-base shadow-lg shadow-primary/20" data-testid="button-access">
                {isFetching ? "Decrypting..." : "Access"}
              </Button>
            </form>

            {error && !isFetching && (
              <Alert variant="destructive" className="mt-6 bg-destructive/10 border-destructive/20 text-destructive-foreground">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>Invalid or expired code. Access denied.</AlertDescription>
              </Alert>
            )}

            {video && !isFetching && (
              <div className="mt-8 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="relative aspect-video rounded-lg overflow-hidden bg-black border border-white/10 shadow-2xl">
                  <video 
                    src={video.videoUrl} 
                    controls 
                    className="w-full h-full object-contain"
                    controlsList="nodownload"
                    playsInline
                    data-testid="video-player"
                  />
                </div>
                <div className="bg-secondary/30 rounded-lg p-4 border border-white/5">
                  <p className="text-foreground/90 leading-relaxed text-sm md:text-base whitespace-pre-wrap" data-testid="text-caption">
                    {video.caption}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
