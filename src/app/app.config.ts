import { ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  LucideAngularModule,
  Sun, Moon, Menu, X,
  ArrowRight, ArrowLeft,
  UserRoundPlus, Users, Layers, RefreshCw,
  UserRound, Dumbbell, Apple,
  ShieldCheck, Lock, Accessibility,
  Eye, EyeOff, TriangleAlert, Info,
  LogIn, LogOut, UserPlus,
  Calendar, Clock, Activity, CircleCheck, Check, MessageSquare, Flame, Sparkles,
} from 'lucide-angular';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    importProvidersFrom(
      LucideAngularModule.pick({
        Sun, Moon, Menu, X,
        ArrowRight, ArrowLeft,
        UserRoundPlus, Users, Layers, RefreshCw,
        UserRound, Dumbbell, Apple,
        ShieldCheck, Lock, Accessibility,
        Eye, EyeOff, TriangleAlert, Info,
        LogIn, LogOut, UserPlus,
        Calendar, Clock, Activity, CircleCheck, Check, MessageSquare, Flame, Sparkles,
      })
    ),
  ],
};