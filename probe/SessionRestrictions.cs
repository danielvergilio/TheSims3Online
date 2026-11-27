using System;
using System.Collections.Generic;
using System.Reflection;
using Sims3.Gameplay;
using Sims3.Gameplay.Core;
using Sims3.UI;
using Sims3.UI.Hud;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sSessionRestrictionsStarted;
        private static bool sSessionRestrictionsReported;
        private static IOptionsModel sSessionOptionsModel;
        private static bool sSessionOptionsDirty;
        private static bool sSessionOptionsApplying;
        private static bool sSessionConsoleReflectionChecked;
        private static FieldInfo sSessionConsoleDialogField;
        private static readonly Dictionary<Lot, bool> sSessionBuildLotFlags = new Dictionary<Lot, bool>();

        private static void StartSessionRestrictions()
        {
            StopSessionRestrictions();
            sSessionRestrictionsStarted = true;
            LotManager.EnteringBuildBuyMode += OnSessionBuildBuyEntering;
            TrySubscribeSessionOptions();
            sSessionOptionsDirty = true;
        }

        private static void StopSessionRestrictions()
        {
            if (sSessionRestrictionsStarted) LotManager.EnteringBuildBuyMode -= OnSessionBuildBuyEntering;
            sSessionRestrictionsStarted = false;
            sSessionRestrictionsReported = false;
            if (sSessionOptionsModel != null)
            {
                try { sSessionOptionsModel.OptionsChanged -= OnSessionOptionsChanged; } catch { }
                sSessionOptionsModel = null;
            }
            sSessionOptionsDirty = sSessionOptionsApplying = false;
            foreach (KeyValuePair<Lot, bool> item in sSessionBuildLotFlags)
            {
                try { if (item.Key != null) item.Key.BuildBuyEnabledOnLot = item.Value; } catch { }
            }
            sSessionBuildLotFlags.Clear();
            try { HudController.EnableBuildMode = true; HudController.EnableBuyMode = true; } catch { }
        }

        private static void OnSessionBuildBuyEntering()
        {
            if (!sSessionRestrictionsStarted || !PlayerModeEnabled) return;
            ScheduleNetworkPump();
        }

        private static void TrySubscribeSessionOptions()
        {
            try
            {
                Sims3.Gameplay.UI.Responder responder = Sims3.Gameplay.UI.Responder.Instance;
                if (responder == null || responder.OptionsModel == null) return;
                IOptionsModel model = responder.OptionsModel;
                if (model == sSessionOptionsModel) return;
                if (sSessionOptionsModel != null) sSessionOptionsModel.OptionsChanged -= OnSessionOptionsChanged;
                sSessionOptionsModel = model;
                sSessionOptionsModel.OptionsChanged += OnSessionOptionsChanged;
            }
            catch (Exception ex) { SessionPolicyError("options-subscription", ex); }
        }

        private static void OnSessionOptionsChanged()
        {
            if (!sSessionRestrictionsStarted || !PlayerModeEnabled || sSessionOptionsApplying) return;
            // UI callback: mark the policy dirty and queue its simulator task.
            // SetSessionOption may invoke options callbacks; the apply guard
            // prevents those writes from recursively scheduling another apply.
            sSessionOptionsDirty = true;
            ScheduleNetworkPump();
        }

        private static void ApplyQueuedSessionOptions()
        {
            if (!sSessionOptionsDirty || sSessionOptionsApplying) return;
            sSessionOptionsDirty = false;
            sSessionOptionsApplying = true;
            try
            {
                ApplySessionPolicy();
                LockSessionSpeed();
                LogSessionPolicy();
                Log("session options locked after options-change callback");
            }
            catch (Exception ex) { SessionPolicyError("options-lock", ex); }
            finally { sSessionOptionsApplying = false; }
        }

        private static void CancelSessionCheatConsole()
        {
            try
            {
                if (!sSessionConsoleReflectionChecked)
                {
                    sSessionConsoleReflectionChecked = true;
                    sSessionConsoleDialogField = typeof(CommandConsoleDialog).GetField("sDialog", BindingFlags.NonPublic | BindingFlags.Static);
                }
                if (sSessionConsoleDialogField == null)
                    throw new MissingFieldException("CommandConsoleDialog.sDialog");
                CommandConsoleDialog dialog = sSessionConsoleDialogField.GetValue(null) as CommandConsoleDialog;
                if (dialog == null) return;
                // Console CancelID is 4. Its OnEnd executes a command only for
                // OkayID 3; cancellation closes the UI without executing text.
                // Show() retains responsibility for clearing sDialog/disposal.
                dialog.OnTriggerCancel();
                Log("session console canceled");
            }
            catch (Exception ex) { SessionPolicyError("console-cancel", ex); }
        }

        // Run in the simulator pump. The native overlay also consumes the public
        // keyboard shortcuts before the engine; internal mod commands stay intact.
        private static void EnforceSessionRestrictions()
        {
            if (!sSessionRestrictionsStarted || !PlayerModeEnabled) return;
            TrySubscribeSessionOptions();
            CancelSessionCheatConsole();
            ApplyQueuedSessionOptions();
            try
            {
                Cheats.sTestingCheatsEnabled = false;
                Cheats.sMovieMakerModeEnabled = false;
                GameStates.sAlwaysAllowBuildBuy = false;
                HudController.EnableBuildMode = false;
                HudController.EnableBuyMode = false;
                foreach (Lot lot in LotManager.AllLots)
                {
                    if (lot == null || lot.IsWorldLot) continue;
                    if (!sSessionBuildLotFlags.ContainsKey(lot)) sSessionBuildLotFlags.Add(lot, lot.BuildBuyEnabledOnLot);
                    if (lot.BuildBuyEnabledOnLot) lot.BuildBuyEnabledOnLot = false;
                    if (lot.BuildBuyOnThisLotCheatEnabled) lot.BuildBuyOnThisLotCheatEnabled = false;
                }
                if (sPlayerSelected && GameStates.IsBuildBuyLikeState)
                {
                    GameStates.TransitionToLiveMode();
                    Log("session restrictions rejected build/buy transition");
                }
                if (!sSessionRestrictionsReported)
                {
                    sSessionRestrictionsReported = true;
                    Log("session restrictions build=False buy=False testingCheats=" + Cheats.sTestingCheatsEnabled +
                        " nativeShortcutGate=required lots=" + sSessionBuildLotFlags.Count);
                }
            }
            catch (Exception ex) { SessionPolicyError("player-restrictions", ex); }
        }
    }
}
