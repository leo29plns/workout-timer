import ExpoModulesCore
import MediaPlayer

// The phone's own output volume, as a slider. MPVolumeView is the only control
// Apple gives apps for it: there is no API to set the volume from code, so the
// slider has to be Apple's view rather than one drawn in JS.
// The iOS simulator draws nothing here; it needs a real phone.
class SystemVolumeView: ExpoView {
    private let slider = MPVolumeView()

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        // Only the slider: where the sound goes is picked in Control Center.
        slider.showsRouteButton = false
        addSubview(slider)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        slider.frame = bounds
    }

    func setColor(_ color: UIColor?) {
        slider.tintColor = color
    }
}
