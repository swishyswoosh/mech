package app.droid.mech;

import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import com.facebook.react.uimanager.ViewManager;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class R2BlePackage extends BaseReactPackage {

  @Override
  public NativeModule getModule(String name, ReactApplicationContext context) {
    switch (name) {
      case "R2AppInfo":
        return new R2AppInfoModule(context);
      case "R2Ble":
        return new R2BleModule(context);
      case "R2ExternalInput":
        return new R2ExternalInputModule(context);
      case "R2CockpitPlatform":
        return new R2CockpitPlatformModule(context);
      default:
        return null;
    }
  }

  @Override
  public ReactModuleInfoProvider getReactModuleInfoProvider() {
    return () -> {
      Map<String, ReactModuleInfo> modules = new HashMap<>();
      for (String name : new String[] {
        "R2AppInfo",
        "R2Ble",
        "R2ExternalInput",
        "R2CockpitPlatform",
      })
        modules.put(
          name,
          new ReactModuleInfo(name, "app.droid.mech." + name + "Module", false, false, false, false)
        );
      return modules;
    };
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Arrays.asList(new R2InputViews.SliderManager(), new R2InputViews.DriveManager());
  }
}
