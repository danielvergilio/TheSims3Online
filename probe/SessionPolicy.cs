using System;
using System.Collections.Generic;
using System.Reflection;
using System.Text;
using Sims3.Gameplay.ActorSystems;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.Controllers;
using Sims3.Gameplay.Seasons;
using Sims3.Gameplay.StoryProgression;
using Sims3.Gameplay.UI;
using Sims3.SimIFace;
using Sims3.SimIFace.Enums;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static readonly Dictionary<string, bool> sSessionPolicyErrors = new Dictionary<string, bool>();
        private static readonly string[] sSessionOffOptions = new string[] {
            "AutonomyLevel", "PetAutonomyLevel", "EnableStoryProgression", "EnableAging",
            "EnablePets", "EnableCelebrities", "FogEnabled", "RainEnabled", "SnowEnabled", "HailEnabled",
            "FallEnabled", "WinterEnabled", "SpringEnabled", "EnableLunarCycle", "EnableLunarPhase",
            "EnableTutorial", "EnableIntroTutorial"
        };

        // Call on the simulator thread after world load, after importing a player,
        // and periodically. The launcher establishes identical options before load.
        private static void ApplySessionPolicy()
        {
            try
            {
                foreach (string key in sSessionOffOptions) SetSessionOption(key, 0);
                SetSessionOption("DisableAutonomyForSelectedSim", 1);
                SetSessionOption("SummerEnabled", 1);
                SetSessionOption("LunarPhaseLength", 4);
                SetSessionOption("SimWhileMinimized", 1);
                // These setters cancel autonomous/linked interactions even when
                // the value is unchanged. Reapplying the policy must not cancel
                // an interaction the player has already started.
                if (AutonomyRestrictions.GetLevel() != AutonomyLevel.OffForAllSims)
                    AutonomyRestrictions.SetLevel(AutonomyLevel.OffForAllSims);
                if (AutonomyRestrictions.GetLevel(false) != AutonomyLevel.OffForAllSims)
                    AutonomyRestrictions.SetPetLevel(AutonomyLevel.OffForAllSims);
                AutonomyRestrictions.sDisableAutonomyForSelectedSim = true;
            }
            catch (Exception ex) { SessionPolicyError("autonomy/options", ex); }
            try
            {
                if (SessionStoryMode() != StoryProgressionService.Mode.Disabled.ToString())
                    StoryProgressionService.SetMode(StoryProgressionService.Mode.Disabled);
            }
            catch (Exception ex) { SessionPolicyError("story", ex); }
            try { if (AgingManager.Singleton != null && AgingManager.Singleton.Enabled) AgingManager.Singleton.Enabled = false; }
            catch (Exception ex) { SessionPolicyError("aging", ex); }
            try
            {
                // The base-only process has no EP8 season content. Do not ask
                // SeasonsManager to lazy-allocate its DLC managers in that mode.
                if (((uint)GameUtils.GetProductFlags() & (uint)ProductVersion.EP8) != 0 && SeasonsManager.Enabled)
                {
                    bool resetWeather = false;
                    Weather[] weatherTypes = new Weather[] { Weather.Fog, Weather.Rain, Weather.Snow, Weather.Hail };
                    foreach (Weather weather in weatherTypes)
                    {
                        if (!SeasonsManager.IsWeatherEnabled(weather)) continue;
                        SeasonsManager.SetWeatherEnabled(weather, false);
                        resetWeather = true;
                    }
                    if (resetWeather) SeasonsManager.ResetWeatherQueue();
                    if (!SeasonsManager.GetSeasonEnabled(Season.Summer)) SeasonsManager.SetSeasonEnabled(Season.Summer, true);
                    Season[] otherSeasons = new Season[] { Season.Fall, Season.Winter, Season.Spring };
                    foreach (Season season in otherSeasons)
                        if (SeasonsManager.GetSeasonEnabled(season)) SeasonsManager.SetSeasonEnabled(season, false);
                    if (SeasonsManager.CurrentSeason != Season.Summer) SeasonsManager.ForceRequestSeason(Season.Summer);
                }
            }
            catch (Exception ex) { SessionPolicyError("weather/seasons", ex); }
            try
            {
                // New moon (4) avoids full-moon lighting, zombies and lunacy.
                // EndLunarCycle removes scheduled cycle, lighting and sunrise callbacks.
                LunarCycleManager.EndLunarCycle();
                if (World.GetLunarPhase() != 4) World.ForceLunarPhase(4);
            }
            catch (Exception ex) { SessionPolicyError("lunar", ex); }
        }

        private static void SetSessionOption(string key, uint expected)
        {
            uint value;
            if (OptionsModel.GetOptionSetting(key, out value) && value == expected) return;
            if (!OptionsModel.SetOptionSetting(key, expected))
            {
                string error = "option:" + key;
                if (!sSessionPolicyErrors.ContainsKey(error))
                { sSessionPolicyErrors[error] = true; Log("session policy option unavailable key=" + key); }
                FailRequiredSessionOption(key, "O jogo recusou a configuracao obrigatoria " + key + "=" + expected);
                return;
            }
            if (OptionsModel.GetOptionSetting(key, out value) && value != expected)
            {
                Log("session policy option readback mismatch key=" + key + " expected=" + expected + " actual=" + value);
                FailRequiredSessionOption(key, "A configuracao obrigatoria " + key + " permaneceu " + value + " em vez de " + expected);
            }
        }

        private static void FailRequiredSessionOption(string key, string reason)
        {
            switch (key)
            {
                case "AutonomyLevel": case "PetAutonomyLevel": case "EnableStoryProgression": case "EnableAging":
                case "DisableAutonomyForSelectedSim": case "SimWhileMinimized":
                    if (MultiplayerSessionRequested && MultiplayerWorldActive) FailMultiplayerSession("SESSION_OPTION", reason);
                    break;
                // Missing DLC options remain a capability diagnostic.
            }
        }

        private static void SessionPolicyError(string component, Exception error)
        {
            if (MultiplayerSessionRequested && MultiplayerWorldActive)
                FailMultiplayerSession("SESSION_POLICY", component + ": " + error.GetType().Name + ": " + error.Message);
            if (sSessionPolicyErrors.ContainsKey(component)) return;
            sSessionPolicyErrors[component] = true;
            Log("session policy error component=" + component + " " + error.GetType().Name + " " + error.Message);
        }

        private static string SessionStoryMode()
        {
            try
            {
                FieldInfo serviceField = typeof(StoryProgressionService).GetField("sService", BindingFlags.NonPublic | BindingFlags.Static);
                object service = serviceField == null ? null : serviceField.GetValue(null);
                if (service == null) return "service-none";
                FieldInfo modeField = typeof(StoryProgressionService).GetField("mMode", BindingFlags.NonPublic | BindingFlags.Instance);
                return modeField == null ? "unavailable" : modeField.GetValue(service).ToString();
            }
            catch { return "unavailable"; }
        }

        private static void LogSessionPolicy()
        {
            StringBuilder options = new StringBuilder();
            foreach (string key in sSessionOffOptions)
            {
                uint value;
                if (options.Length != 0) options.Append(",");
                options.Append(key + "=" + (OptionsModel.GetOptionSetting(key, out value) ? value.ToString() : "unavailable"));
            }
            string aging = AgingManager.Singleton == null ? "manager-none" : AgingManager.Singleton.Enabled.ToString();
            Log("session policy autonomy=" + AutonomyRestrictions.GetLevel() + " pets=" + AutonomyRestrictions.GetLevel(false) +
                " selectedDisabled=" + AutonomyRestrictions.sDisableAutonomyForSelectedSim + " aging=" + aging + " story=" + SessionStoryMode() +
                " lunarPhase=" + World.GetLunarPhase() + " speed=" + Sims3.Gameplay.Gameflow.CurrentGameSpeed +
                " speedLocked=" + Sims3.Gameplay.Gameflow.GameSpeedLocked + " options=" + options);
        }
    }
}
