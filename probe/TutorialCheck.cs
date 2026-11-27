using System;
using Sims3.SimIFace;
using Sims3.Gameplay;
using Sims3.UI;

[assembly: Tunable]
namespace TS3TutorialCheck
{
    public class Bootstrap
    {
        [Tunable]
        protected static bool kInstantiator = false;
        static Bootstrap()
        {
            World.OnWorldLoadFinishedEventHandler += new EventHandler(OnWorldLoadFinished);
        }
        private static void OnWorldLoadFinished(object sender, EventArgs args)
        {
            Sims3.Gameplay.Gameflow.SetGameSpeed(Sims3.Gameplay.Gameflow.GameSpeed.Pause, Sims3.Gameplay.Gameflow.SetGameSpeedContext.GameStates);
            StyledNotification.Show(new StyledNotification.Format("Teste do mod TS3 iniciado", StyledNotification.NotificationStyle.kGameMessagePositive));
        }
    }
}
