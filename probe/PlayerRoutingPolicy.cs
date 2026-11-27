using System;
using System.Collections.Generic;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Core;
using Sims3.Gameplay.ObjectComponents;
using Sims3.Gameplay.Objects.Vehicles;
using Sims3.SimIFace;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sPlayerRoutingPolicyStarted;
        private static readonly Dictionary<ulong, string> sPlayerRoutingPolicyStatus = new Dictionary<ulong, string>();

        private static void StartPlayerRoutingPolicy()
        {
            if (sPlayerRoutingPolicyStarted || !PlayerModeEnabled) return;
            // This is a multicast field, not an exclusive callback slot.
            RoutingComponent.sPrePlanProfileCallback += PlayerPrePlanRoutePolicy;
            sPlayerRoutingPolicyStarted = true;
            Log("session routing policy go-here-visits=teleport-or-short-walk other-routes=personal-vehicle-or-foot enabled");
        }

        private static void StopPlayerRoutingPolicy()
        {
            if (sPlayerRoutingPolicyStarted)
                RoutingComponent.sPrePlanProfileCallback -= PlayerPrePlanRoutePolicy;
            sPlayerRoutingPolicyStarted = false;
            sPlayerRoutingPolicyStatus.Clear();
        }

        private static bool IsRoutingPlayer(Sim sim)
        {
            if (sim == null || sim.SimDescription == null) return false;
            foreach (SimDescription player in sPlayerSims.Values)
                if (player == sim.SimDescription) return true;
            return false;
        }

        private static bool IsPersonalLandVehicle(Vehicle vehicle)
        {
            return vehicle != null && !vehicle.HasBeenDestroyed && vehicle is IOwnableVehicle &&
                !(vehicle is CarNpc) && !(vehicle is Boat);
        }

        private static bool CanUsePersonalVehicle(Sim planner, IOwnableVehicle ownable)
        {
            Vehicle vehicle = ownable as Vehicle;
            return IsPersonalLandVehicle(vehicle) &&
                (vehicle.Driver == null || IsRoutingPlayer(vehicle.Driver)) &&
                planner.CanUseVehicleRightNow(ownable, true, false);
        }

        private static bool HasPersonalLandVehicleOnLot(Sim planner, Lot lot)
        {
            if (lot == null) return false;
            foreach (Vehicle vehicle in lot.GetObjects<Vehicle>())
                if (CanUsePersonalVehicle(planner, vehicle as IOwnableVehicle)) return true;
            return false;
        }

        private static bool HasUsablePersonalLandVehicle(Sim planner, Lot currentLot)
        {
            // GetOwnedAndUsableVehicle(..., false, ...) still creates career cars
            // in some branches. Inspect existing objects instead; never request,
            // reserve, move or create a vehicle while deciding the routing mode.
            Sim.ISelectVehicleInteraction selection = planner.CurrentInteraction as Sim.ISelectVehicleInteraction;
            Vehicle selected = selection == null ? null : selection.SelectedVehicle;
            if (IsPersonalLandVehicle(selected) && (selected.Driver == null || IsRoutingPlayer(selected.Driver))) return true;
            if (CanUsePersonalVehicle(planner, planner.GetReservedVehicle() as IOwnableVehicle)) return true;
            if (CanUsePersonalVehicle(planner, planner.GetPreferredVehicle())) return true;
            if (planner.Inventory != null)
                foreach (IOwnableVehicle vehicle in planner.Inventory.FindAll<IOwnableVehicle, Vehicle>(true))
                    if (CanUsePersonalVehicle(planner, vehicle)) return true;
            if (HasPersonalLandVehicleOnLot(planner, currentLot)) return true;
            return planner.LotHome != currentLot && HasPersonalLandVehicleOnLot(planner, planner.LotHome);
        }

        private static void LogPlayerRoutingStatus(Sim planner, string status)
        {
            ulong id = NetworkSimId(planner.SimDescription);
            string previous;
            if (sPlayerRoutingPolicyStatus.TryGetValue(id, out previous) && previous == status) return;
            sPlayerRoutingPolicyStatus[id] = status;
            Log("session routing sim=" + id + " " + status);
        }

        private static void PlayerPrePlanRoutePolicy(Route route, Vector3 point, Sim planner, string moveMode,
            Lot currentLot, Lot destinationLot)
        {
            if (MultiplayerSessionFailed || !sPlayerRoutingPolicyStarted || !PlayerModeEnabled || route == null || !IsRoutingPlayer(planner)) return;
            try
            {
                PreparePlayerPresentationForCommand(planner);
                Vehicle boarded = planner.RoutingComponent == null ? null : planner.RoutingComponent.RoutingParent as Vehicle;
                if (boarded == null && !route.GetOption(Route.RouteOption.BeginAsCar) && NetworkTravelAvoidVehicles(planner.CurrentInteraction))
                {
                    // Travel was already relocated by the authoritative start
                    // plan. Original Run now plans only its final local approach.
                    // Do not let a reserved/owned car reintroduce a taxi route.
                    route.SetOption(Route.RouteOption.EnablePlanningAsCar, false);
                    route.SetOption(Route.RouteOption.DisablePlanningAsPedestrian, false);
                    LogPlayerRoutingStatus(planner, "travel-local-approach no-car");
                    return;
                }
                if (boarded != null)
                {
                    if (IsPersonalLandVehicle(boarded) && IsRoutingPlayer(boarded.Driver))
                        LogPlayerRoutingStatus(planner, "route-personal-vehicle boarded");
                    else if (boarded is CarNpc)
                        LogPlayerRoutingStatus(planner, "route-foot unavailable already-boarded-npc-vehicle");
                    // A planned route cannot safely turn an already boarded Sim
                    // into a pedestrian. Prevent the next taxi before boarding.
                    return;
                }
                if (route.GetOption(Route.RouteOption.BeginAsCar))
                {
                    LogPlayerRoutingStatus(planner, "route-foot unavailable begin-as-car-without-routing-parent");
                    return;
                }
                if (HasUsablePersonalLandVehicle(planner, currentLot))
                {
                    LogPlayerRoutingStatus(planner, "route-personal-vehicle available");
                    return;
                }
                route.SetOption(Route.RouteOption.EnablePlanningAsCar, false);
                route.SetOption(Route.RouteOption.DisablePlanningAsPedestrian, false);
                LogPlayerRoutingStatus(planner, "route-foot no-owned-vehicle");
            }
            catch (Exception ex)
            {
                LogPlayerRoutingStatus(planner, "route-policy-error " + ex.GetType().Name + " " + ex.Message);
                FailMultiplayerSession("ROUTING_POLICY", ex.GetType().Name + ": " + ex.Message);
            }
        }
    }
}
