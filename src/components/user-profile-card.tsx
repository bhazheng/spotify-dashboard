"use client";

import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, User, Users, MapPin, CreditCard, Mail } from "lucide-react";
import { motion } from "motion/react";

interface UserProfileCardProps {
  user: SpotifyApi.CurrentUsersProfileResponse | null;
}

export function UserProfileCard({ user }: UserProfileCardProps) {
  if (!user) return null;

  const displayName = user.display_name || "Spotify User";
  const avatarUrl = user.images?.[0]?.url || "";
  const followers = user.followers?.total || 0;
  const product = user.product || "unknown"; // "premium", "free", "open"
  const country = user.country || "Unknown";
  const profileUrl = user.external_urls?.spotify || "#";
  const email = user.email || null;
  const userId = user.id || "unknown";

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Card className="liquid-glass-card rounded-2xl border border-white/10 overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-primary via-secondary to-accent opacity-70" />
        
        <CardContent className="p-4 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-6 w-full md:w-auto">
            {/* Avatar Section */}
            <div className="relative shrink-0">
              <Avatar className="h-16 w-16 sm:h-20 sm:w-20 border-2 border-white/10 shadow-xl rounded-xl sm:rounded-2xl">
                <AvatarImage src={avatarUrl} alt={displayName} className="object-cover" />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-xl sm:text-2xl font-bold rounded-xl sm:rounded-2xl">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {product === "premium" && (
                <div className="absolute -bottom-2 -right-2 bg-primary text-primary-foreground text-[9px] font-bold font-mono px-1.5 py-0.5 rounded shadow-lg border border-white/20">
                  PRO
                </div>
              )}
            </div>

            {/* User Details */}
            <div className="space-y-1 sm:space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl md:text-2xl font-bold font-mono text-foreground truncate">
                  {displayName}
                </h2>
                <a 
                  href={profileUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
                  title="Open Spotify Profile"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
              
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs font-mono text-muted-foreground">
                <div className="flex items-center gap-1">
                  <User className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-secondary" />
                  <span className="truncate">id: {userId}</span>
                </div>
                {email && (
                  <div className="flex items-center gap-1 hidden xs:flex">
                    <Mail className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-accent" />
                    <span className="truncate">{email}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Stats & Tags Section */}
          <div className="flex flex-wrap md:flex-col items-center md:items-end gap-2 sm:gap-3 w-full md:w-auto bg-black/10 md:bg-transparent p-3 md:p-0 rounded-xl md:rounded-none border border-white/5 md:border-none">
            <div className="flex items-center gap-1.5 px-2 py-1 bg-white/5 rounded-lg border border-white/5">
              <Users className="h-3.5 w-3.5 text-primary" />
              <span className="text-[11px] sm:text-xs font-mono font-bold text-foreground">
                {followers.toLocaleString()}
              </span>
              <span className="text-[9px] sm:text-[10px] font-mono text-muted-foreground uppercase ml-0.5">
                Followers
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[8px] px-2 py-0.5 flex items-center gap-1">
                <CreditCard className="h-2.5 w-2.5" />
                {product.toUpperCase()}
              </Badge>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[8px] px-2 py-0.5 flex items-center gap-1">
                <MapPin className="h-2.5 w-2.5" />
                {country}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

