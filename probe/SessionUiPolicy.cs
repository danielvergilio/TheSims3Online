using System;
using System.Collections.Generic;
using System.Reflection;
using Sims3.Gameplay.UI;
using Sims3.UI;
using Sims3.UI.Hud;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sSessionUiPolicyStarted, sSessionUiPreviousModals;
        private static FieldInfo sSessionPuckInstance, sSessionPuckController, sSessionPuckOptions, sSessionPuckCommon;
        private static FieldInfo sSessionPuckMenuInfo, sSessionQueuedOption, sSessionEditTownEnabled, sSessionSaveDisabled;
        private static bool sSessionPreviousEditTown;
        private static readonly Dictionary<WindowBase, bool> sSessionUiDisabledButtons = new Dictionary<WindowBase, bool>();
        private static readonly Dictionary<OptionsModel, bool> sSessionUiSaveModels = new Dictionary<OptionsModel, bool>();
        private static readonly List<FieldInfo> sSessionKnownDialogFields = new List<FieldInfo>();

        private static FieldInfo SessionUiField(Type type, string name, bool isStatic)
        {
            FieldInfo field = type.GetField(name, BindingFlags.Public | BindingFlags.NonPublic |
                (isStatic ? BindingFlags.Static : BindingFlags.Instance));
            if (field == null) throw new MissingFieldException(type.FullName, name);
            return field;
        }

        private static void StartSessionUiPolicy()
        {
            StopSessionUiPolicy();
            if (!PlayerModeEnabled || MultiplayerSessionFailed) return;
            try
            {
                Type puck = typeof(HudController).Assembly.GetType("Sims3.UI.Hud.Puck", true);
                sSessionPuckInstance = SessionUiField(puck, "sInstance", true);
                sSessionPuckController = SessionUiField(puck, "mPuckController", false);
                Type controller = sSessionPuckController.FieldType;
                sSessionPuckOptions = SessionUiField(controller, "mOptionsButton", false);
                sSessionPuckCommon = SessionUiField(controller, "mPuckCommon", false);
                Type common = sSessionPuckCommon.FieldType;
                sSessionPuckMenuInfo = SessionUiField(common, "mOptionsMenuInfo", false);
                sSessionQueuedOption = SessionUiField(common, "mQueuedMenuOption", false);
                Type editTown = typeof(HudController).Assembly.GetType("Sims3.UI.GameEntry.EditTownController", true);
                sSessionEditTownEnabled = SessionUiField(editTown, "sEditTownEnabled", true);
                sSessionPreviousEditTown = (bool)sSessionEditTownEnabled.GetValue(null);
                sSessionSaveDisabled = SessionUiField(typeof(OptionsModel), "mUIDisableSave", false);
                sSessionUiPreviousModals = ModalDialog.EnableModalDialogs;
                sSessionUiPolicyStarted = true;
                PopupMenu.OnOptionsMenuPreAddCallback += OnSessionOptionsMenuPreAdd;
                // These EA dialogs keep their active instance here. Reading only
                // known classes avoids initializing every UI type by reflection.
                foreach (string name in new string[] { "SimpleMessageDialog", "TwoButtonDialog", "ThreeButtonDialog",
                    "StringInputDialog", "ObjectPickerDialog", "PopupMenu", "CommandConsoleDialog" })
                {
                    Type dialog = typeof(ModalDialog).Assembly.GetType("Sims3.UI." + name, false);
                    if (dialog == null) continue;
                    FieldInfo active = dialog.GetField("sDialog", BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static);
                    if (active != null && typeof(ModalDialog).IsAssignableFrom(active.FieldType)) sSessionKnownDialogFields.Add(active);
                }
                EnforceSessionUiPolicy();
                Log("session UI protected save=False edit-town=False options-menu=False modal-dialogs=False");
            }
            catch (Exception error) { FailMultiplayerSession("SESSION_UI_START", error.GetType().Name + ": " + error.Message); }
        }

        private static object SessionUiPuckCommon(out object controller)
        {
            controller = null;
            if (sSessionPuckInstance == null) return null;
            object puck = sSessionPuckInstance.GetValue(null);
            if (puck == null) return null;
            controller = sSessionPuckController.GetValue(puck);
            return controller == null ? null : sSessionPuckCommon.GetValue(controller);
        }

        private static void OnSessionOptionsMenuPreAdd(int index, ref bool enabled, ref string tooltip)
        {
            if (!sSessionUiPolicyStarted || !PlayerModeEnabled) return;
            try
            {
                object controller;
                object common = SessionUiPuckCommon(out controller);
                // This event is shared with other popup menus. Only the Puck's
                // active menu proves that its indexed entries are session controls.
                if (common == null || sSessionPuckMenuInfo.GetValue(common) == null) return;
                enabled = false;
                tooltip = "Indisponivel durante a sessao multiplayer.";
            }
            catch (Exception error) { FailMultiplayerSession("SESSION_UI_MENU", error.GetType().Name + ": " + error.Message); }
        }

        private static void EnforceSessionUiPolicy()
        {
            if (!sSessionUiPolicyStarted || !PlayerModeEnabled || MultiplayerSessionFailed) return;
            try
            {
                // EA Show methods check this flag before constructing dialogs
                // and acquiring pause tokens. Direct-construction exceptions are
                // canceled below when their active window is observable.
                ModalDialog.EnableModalDialogs = false;
                sSessionEditTownEnabled.SetValue(null, false);
                Sims3.Gameplay.UI.Responder responder = Sims3.Gameplay.UI.Responder.Instance;
                OptionsModel options = responder == null ? null : responder.OptionsModel as OptionsModel;
                if (options != null)
                {
                    if (!sSessionUiSaveModels.ContainsKey(options)) sSessionUiSaveModels.Add(options, (bool)sSessionSaveDisabled.GetValue(options));
                    // OptionsModel.SaveGameTask checks this before any save IO.
                    options.UIDisableSave = true;
                }
                object controller;
                object common = SessionUiPuckCommon(out controller);
                if (controller != null)
                {
                    WindowBase button = sSessionPuckOptions.GetValue(controller) as WindowBase;
                    if (button != null)
                    {
                        if (!sSessionUiDisabledButtons.ContainsKey(button)) sSessionUiDisabledButtons.Add(button, button.Enabled);
                        button.Enabled = false;
                    }
                }
                if (common != null)
                {
                    sSessionQueuedOption.SetValue(common, Enum.ToObject(sSessionQueuedOption.FieldType, 17)); // Invalid, not SaveGame(0).
                    if (sSessionPuckMenuInfo.GetValue(common) != null) PopupMenu.CloseOptions();
                }
                WindowBase modalWindow = UIManager.GetModalWindow();
                if (modalWindow != null)
                    foreach (FieldInfo field in sSessionKnownDialogFields)
                    {
                        ModalDialog dialog = field.GetValue(null) as ModalDialog;
                        if (dialog != null && dialog.ModalDialogWindow == modalWindow)
                        { dialog.OnTriggerCancel(); Log("session modal canceled type=" + dialog.GetType().FullName); break; }
                    }
            }
            catch (Exception error) { FailMultiplayerSession("SESSION_UI_POLICY", error.GetType().Name + ": " + error.Message); }
        }

        private static void StopSessionUiPolicy()
        {
            if (sSessionUiPolicyStarted)
            {
                PopupMenu.OnOptionsMenuPreAddCallback -= OnSessionOptionsMenuPreAdd;
                ModalDialog.EnableModalDialogs = sSessionUiPreviousModals;
                if (sSessionEditTownEnabled != null) sSessionEditTownEnabled.SetValue(null, sSessionPreviousEditTown);
                foreach (KeyValuePair<OptionsModel, bool> model in sSessionUiSaveModels) model.Key.UIDisableSave = model.Value;
                foreach (KeyValuePair<WindowBase, bool> button in sSessionUiDisabledButtons)
                    try { button.Key.Enabled = button.Value; } catch { }
            }
            sSessionUiPolicyStarted = false;
            sSessionKnownDialogFields.Clear(); sSessionUiSaveModels.Clear(); sSessionUiDisabledButtons.Clear();
        }
    }
}
