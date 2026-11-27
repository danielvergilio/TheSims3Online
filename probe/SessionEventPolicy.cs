using System;
using System.Collections.Generic;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Controllers;
using Sims3.Gameplay.Interfaces;
using Sims3.Gameplay.Interactions;
using Sims3.Gameplay.Objects.Electronics;
using Sims3.Gameplay.Objects.Miscellaneous;
using Sims3.Gameplay.Opportunities;
using Sims3.Gameplay.Utilities;
using Sims3.SimIFace;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sSessionEventPolicyStarted;
        private static readonly List<IGameObject> sSessionDisabledPhones = new List<IGameObject>();
        private static readonly Dictionary<FieldInfo, object> sSessionEventTunings = new Dictionary<FieldInfo, object>();
        private static int[] sSessionNoOpportunityCalls;

        private static void SetSessionEventTuning(Type type, string name, object value)
        {
            FieldInfo field = type.GetField(name, BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic);
            if (field == null) throw new MissingFieldException(type.FullName, name);
            if (!sSessionEventTunings.ContainsKey(field)) sSessionEventTunings.Add(field, field.GetValue(null));
            field.SetValue(null, value);
        }

        private static void StartSessionEventPolicy()
        {
            StopSessionEventPolicy();
            if (!PlayerModeEnabled || MultiplayerSessionFailed) return;
            sSessionEventPolicyStarted = true;
            EnforceSessionEventPolicy();
            Log("session event producers blocked phones=True random-phone-calls=True random-meteors=True spontaneous-opportunities=True");
        }

        private static bool SessionPhoneType(Type type)
        {
            for (; type != null; type = type.BaseType)
            {
                string name = type.FullName;
                if (name != null && (name.StartsWith("Sims3.Gameplay.Objects.Electronics.Phone+") ||
                    name.StartsWith("Sims3.Gameplay.Objects.Electronics.PhoneCell+") ||
                    name.StartsWith("Sims3.Gameplay.Objects.Electronics.PhoneSmart+"))) return true;
            }
            return false;
        }

        private static bool IsSessionPhoneInteraction(InteractionInstance interaction)
        {
            return PlayerModeEnabled && interaction != null &&
                (interaction.Target is IPhoneCell || SessionPhoneType(interaction.GetType()) ||
                (interaction.InteractionDefinition != null && SessionPhoneType(interaction.InteractionDefinition.GetType())));
        }

        private static bool RejectSessionPhoneInteraction(InteractionInstance interaction, Sim actor)
        {
            if (!IsSessionPhoneInteraction(interaction)) return false;
            if (actor == null) actor = interaction.InstanceActor;
            if (actor != null && actor.InteractionQueue != null)
                actor.InteractionQueue.CancelInteraction(interaction.Id, ExitReason.UserCanceled);
            // A new/callback-stage item may not yet be visible in the queue.
            interaction.Cancelled = true; interaction.CancelledReason = ExitReason.UserCanceled;
            Log("session phone interaction blocked type=" + interaction.GetType().FullName);
            return true;
        }

        private static void EnforceSessionEventPolicy()
        {
            if (!sSessionEventPolicyStarted || !PlayerModeEnabled || MultiplayerSessionFailed) return;
            try
            {
                // Destroy only the controller, never phone inventory objects:
                // the inventory mirror owns their lifetime/identity. PlaceCall
                // and RegisterPhone are explicit no-ops while service is null.
                PhoneService.Destroy();
                SetSessionEventTuning(typeof(Phone), "kChanceForNoCall", 1f);
                SetSessionEventTuning(typeof(Phone), "kChanceForRandomChat", 0f);
                SetSessionEventTuning(typeof(Phone), "kChanceForRandomInviteOver", 0f);
                SetSessionEventTuning(typeof(OpportunityManager), "kNumLocationBasedOpportunities", 0);
                if (sSessionNoOpportunityCalls == null)
                {
                    FieldInfo caps = typeof(OpportunityManager).GetField("kMaxNumOpportunityCallsPerDay", BindingFlags.Static | BindingFlags.NonPublic);
                    if (caps == null) throw new MissingFieldException(typeof(OpportunityManager).FullName, "kMaxNumOpportunityCallsPerDay");
                    int[] current = caps.GetValue(null) as int[];
                    if (current == null) throw new InvalidOperationException("opportunity call caps are unavailable");
                    sSessionNoOpportunityCalls = new int[current.Length];
                }
                SetSessionEventTuning(typeof(OpportunityManager), "kMaxNumOpportunityCallsPerDay", sSessionNoOpportunityCalls);
                if (Meteor.RandomMeteorAlarmHandler != AlarmHandle.kInvalidHandle)
                { AlarmManager.Global.RemoveAlarm(Meteor.RandomMeteorAlarmHandler); Meteor.RandomMeteorAlarmHandler = AlarmHandle.kInvalidHandle; }
                if (MeteorShower.RandomMeteorShowerAlarmHandler != AlarmHandle.kInvalidHandle)
                { AlarmManager.Global.RemoveAlarm(MeteorShower.RandomMeteorShowerAlarmHandler); MeteorShower.RandomMeteorShowerAlarmHandler = AlarmHandle.kInvalidHandle; }
                SetSessionEventTuning(typeof(MeteorShower), "kRandomMeteorShowerChance", 0f);
                foreach (PhoneCell phone in Sims3.Gameplay.Queries.GetObjects<PhoneCell>())
                {
                    if (phone == null || phone.HasBeenDestroyed || phone.InteractionsDisabled) continue;
                    phone.DisableInteractions();
                    if (!sSessionDisabledPhones.Contains(phone)) sSessionDisabledPhones.Add(phone);
                }
                foreach (Sims3.Gameplay.CAS.SimDescription player in sPlayerSims.Values)
                {
                    Sim actor = player == null ? null : player.CreatedSim;
                    if (actor == null || actor.InteractionQueue == null) continue;
                    foreach (InteractionInstance interaction in SnapshotWireQueue(actor)) RejectSessionPhoneInteraction(interaction, actor);
                }
            }
            catch (Exception error) { FailMultiplayerSession("SESSION_EVENT_POLICY", error.GetType().Name + ": " + error.Message); }
        }

        private static void StopSessionEventPolicy()
        {
            foreach (IGameObject phone in sSessionDisabledPhones)
                try { if (phone != null && !phone.HasBeenDestroyed) phone.EnableInteractions(); } catch { }
            foreach (KeyValuePair<FieldInfo, object> tuning in sSessionEventTunings) tuning.Key.SetValue(null, tuning.Value);
            sSessionDisabledPhones.Clear(); sSessionEventTunings.Clear(); sSessionNoOpportunityCalls = null; sSessionEventPolicyStarted = false;
            // Producer alarms/controllers follow world teardown. Do not restart
            // them while quit callbacks are disposing the old world.
        }
    }
}
